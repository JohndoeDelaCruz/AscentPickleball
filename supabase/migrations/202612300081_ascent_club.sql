begin;

-- Internal tables are reachable only through the account-scoped functions below.
create table private.club_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(title) between 2 and 64),
  format text not null check(format in ('league','round_robin','elimination')),
  starts date not null,
  capacity int not null check(capacity between 2 and 16),
  state text not null default 'open' check(state in ('open','live','final','cancelled'))
);
create table private.club_entries (
  id uuid primary key default gen_random_uuid(),
  event uuid not null references private.club_events on delete cascade,
  captain uuid references auth.users on delete set null,
  name text not null check(length(name) between 2 and 40),
  registered timestamptz not null default clock_timestamp(),
  unique(event,captain)
);
create unique index club_team_name on private.club_entries(event,lower(name));
create table private.club_fixtures (
  id uuid primary key default gen_random_uuid(),
  event uuid not null references private.club_events on delete cascade,
  round_no int not null,
  slot int not null,
  a uuid not null references private.club_entries,
  b uuid references private.club_entries,
  score_a int check(score_a between 0 and 99),
  score_b int check(score_b between 0 and 99),
  check(a<>b and score_a<>score_b),
  unique(event,round_no,slot)
);

create table private.club_directory (
  id uuid primary key default gen_random_uuid(),
  member uuid unique not null references auth.users on delete cascade,
  visible boolean not null default false
);
create table private.club_invites (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references private.club_directory on delete cascade,
  recipient uuid not null references private.club_directory on delete cascade,
  play_date date not null,
  state text not null default 'pending' check(state in ('pending','accepted','declined','withdrawn')),
  created timestamptz not null default now(),
  check(sender<>recipient)
);
create unique index club_active_invite on private.club_invites(least(sender,recipient),greatest(sender,recipient))
  where state in ('pending','accepted');
create table private.club_blocks (
  member uuid references private.club_directory on delete cascade,
  blocked uuid references private.club_directory on delete cascade,
  primary key(member,blocked)
);

create table private.club_lessons (
  id uuid primary key default gen_random_uuid(),
  coach text not null check(length(coach) between 2 and 48),
  day date not null,
  start_hour int not null check(start_hour between 0 and 23),
  end_hour int not null check(end_hour between 1 and 24 and end_hour between start_hour+1 and start_hour+7),
  fee int not null check(fee between 0 and 10000000),
  booking uuid references public.bookings on delete set null,
  unique(booking),
  exclude using gist (lower(coach) with =, day with =, int4range(start_hour,end_hour) with &&)
);
create table private.club_rewards (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 2 and 64),
  cost int not null check(cost between 1 and 1000000),
  active boolean not null default true
);
create table private.club_claims (
  id uuid primary key default gen_random_uuid(),
  reward uuid not null references private.club_rewards,
  member uuid not null references auth.users on delete cascade,
  code text unique not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  created timestamptz not null default now(),
  fulfilled timestamptz,
  staff uuid references auth.users on delete set null
);
create index club_claimant on private.club_claims(member);
create unique index club_pending_reward on private.club_claims(member,reward) where fulfilled is null;

do $$
declare t text;
begin
  foreach t in array array['club_events','club_entries','club_fixtures','club_directory','club_invites',
    'club_blocks','club_lessons','club_rewards','club_claims'] loop
    execute format('alter table private.%I enable row level security',t);
    execute format('revoke all on private.%I from public,anon,authenticated',t);
  end loop;
end $$;

-- Build a draw once. Circle rotation gives every pair one meeting, with a bye for odd groups.
create function private.club_draw(e private.club_events, teams uuid[], r int)
returns void language plpgsql set search_path='' as $$
declare n int := cardinality(teams); rounds int; byes int; l uuid; h uuid;
begin
  if n<2 then raise exception 'Club: At least two teams are needed.'; end if;
  if e.format='elimination' then
    byes:=1;
    while byes<n loop byes:=byes*2; end loop;
    byes:=byes-n;
    for j in 1..((n+byes)/2) loop
      insert into private.club_fixtures(event,round_no,slot,a,b)
        values(e.id,r,j,teams[j],case when j>byes then teams[n-j+byes+1] end);
    end loop;
  else
    if n%2=1 then teams:=array_append(teams,null::uuid); n:=n+1; end if;
    rounds:=n-1;
    for k in 1..rounds loop
      for j in 1..(n/2) loop
        l:=teams[j]; h:=teams[n-j+1];
        if l is not null and h is not null then
          insert into private.club_fixtures(event,round_no,slot,a,b) values(e.id,k,j,l,h);
        end if;
      end loop;
      teams:=array[teams[1],teams[n]] || teams[2:n-1];
    end loop;
  end if;
end $$;

create function private.club_event_action(op text, payload jsonb, actor uuid)
returns void language plpgsql set search_path='' as $$
declare
  e private.club_events; team_ids uuid[]; r int;
  team text:=btrim(payload->>'name');
  today date:=(now() at time zone 'Asia/Manila')::date;
begin
  if op not in ('join','leave') then perform private.pos_require_staff(true); end if;
  if op='create' then
    if (payload->>'starts')::date<today then raise exception 'Club: Choose today or later.'; end if;
    insert into private.club_events(title,format,starts,capacity)
      values(team,payload->>'format',(payload->>'starts')::date,(payload->>'capacity')::int);
    return;
  end if;
  select * into strict e from private.club_events where id=(payload->>'event')::uuid for update;
  if e.state in ('cancelled','final') then raise exception 'Club: Event has ended.'; end if;
  if op='cancel' then
    update private.club_events set state='cancelled' where id=e.id;
    return;
  end if;
  if op='score' then
    if e.state<>'live' then raise exception 'Club: Start the event first.'; end if;
    if (payload->>'a')::int is null or (payload->>'b')::int is null or (payload->>'a')::int=(payload->>'b')::int then
      raise exception 'Club: Enter a winning score.'; end if;
    update private.club_fixtures set score_a=(payload->>'a')::int,score_b=(payload->>'b')::int
      where event=e.id and id=(payload->>'fixture')::uuid and score_a is null and b is not null
      returning round_no into r;
    if not found then raise exception 'Club: Game already scored or unavailable.'; end if;
    if exists(select 1 from private.club_fixtures where event=e.id and score_a is null and b is not null) then return; end if;
    if e.format='elimination' then
      select array_agg(case when b is null or score_a>score_b then a else b end order by slot)
        into team_ids from private.club_fixtures where event=e.id and round_no=r;
      if cardinality(team_ids)>1 then perform private.club_draw(e,team_ids,r+1); return; end if;
    end if;
    update private.club_events set state='final' where id=e.id;
    return;
  end if;
  if e.state<>'open' then raise exception 'Club: Registration is closed.'; end if;
  if op in ('join','add') then
    if (select count(*) from private.club_entries where event=e.id)>=e.capacity then raise exception 'Club: This event is full.'; end if;
    insert into private.club_entries(event,captain,name) values(e.id,case when op='join' then actor end,team);
  elsif op in ('leave','remove') then
    delete from private.club_entries where event=e.id and
      (case when op='leave' then captain=actor else id=(payload->>'entry')::uuid end);
    if not found then raise exception 'Club: Team is no longer registered.'; end if;
  elsif op='start' then
    select array_agg(id order by registered,id) into team_ids from private.club_entries where event=e.id;
    if coalesce(cardinality(team_ids),0)<2 then raise exception 'Club: Register at least two teams.'; end if;
    perform private.club_draw(e,team_ids,1);
    update private.club_events set state='live' where id=e.id;
  else raise exception 'Club: Unknown event action.'; end if;
end $$;

create function private.club_partner_action(op text, payload jsonb, actor uuid)
returns void language plpgsql set search_path='' as $$
declare
  me uuid; other uuid:=(payload->>'id')::uuid; d date:=(payload->>'day')::date;
  today date:=(now() at time zone 'Asia/Manila')::date;
begin
  if op='show' then
    if not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null)
      then raise exception 'Club: Verify your email before joining discovery.'; end if;
    if not exists(select 1 from public.player_profiles where user_id=actor and btrim(nickname)<>'' and skill_level is not null)
      then raise exception 'Club: Set a nickname and skill level in your profile.'; end if;
    insert into private.club_directory(member,visible) values(actor,true) on conflict(member) do update set visible=true;
    return;
  end if;
  select id into strict me from private.club_directory where member=actor;
  if op in ('invite','block') then
    perform 1 from private.club_directory where id in (me,other) order by id for update;
    if me=other or not exists(select 1 from private.club_directory where id=other and visible)
      then raise exception 'Club: Player unavailable.'; end if;
    if op='block' then
      insert into private.club_blocks values(me,other) on conflict do nothing;
      delete from private.club_invites where (sender,recipient) in ((me,other),(other,me));
      return;
    end if;
    if not exists(select 1 from private.club_directory where id=me and visible)
      or exists(select 1 from private.club_blocks where (member,blocked) in ((me,other),(other,me)))
      then raise exception 'Club: Player unavailable.'; end if;
    if d is null or d not between today and today+30 then raise exception 'Club: Pick a date within 30 days.'; end if;
    if (select count(*) from private.club_invites where sender=me and created>now()-interval '1 day')>=8
      or exists(select 1 from private.club_invites where sender=me and recipient=other and created>now()-interval '1 day')
      then raise exception 'Club: Invite limit reached. Try again tomorrow.'; end if;
    delete from private.club_invites where sender in (me,other) and recipient in (me,other) and play_date<today;
    insert into private.club_invites(sender,recipient,play_date) values(me,other,d);
  elsif op='hide' then
    update private.club_directory set visible=false where id=me;
    update private.club_invites set state='withdrawn' where me in (sender,recipient) and state in ('pending','accepted');
  elsif op in ('accept','decline','withdraw') then
    update private.club_invites set state=case op when 'accept' then 'accepted' when 'decline' then 'declined' else 'withdrawn' end
      where id=other and play_date>=today and
        ((op in ('accept','decline') and recipient=me and state='pending')
        or (op='withdraw' and (sender=me and state='pending' or me in (sender,recipient) and state='accepted')));
    if not found then raise exception 'Club: Invite unavailable.'; end if;
  else raise exception 'Club: Unknown partner action.'; end if;
end $$;
-- Confirmed court time is authoritative. Cancelling a court frees its coach automatically.
create function private.release_club_lesson()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  update private.club_lessons l set booking=null where l.booking=new.id and
    (new.status<>'confirmed' or new.booking_type<>'court' or new.booking_date<>l.day or
     new.start_hour>l.start_hour or new.start_hour+new.duration<l.end_hour);
  return new;
end $$;
create trigger release_club_lesson after update of status,booking_date,start_hour,duration,booking_type on public.bookings
  for each row execute function private.release_club_lesson();

create function private.club_coach_action(op text,payload jsonb,actor uuid)
returns void language plpgsql set search_path='' as $$
declare
  l private.club_lessons; b public.bookings;
  d date:=(payload->>'day')::date; h int:=(payload->>'start')::int;
begin
  if op='publish' then
    perform private.pos_require_staff(true);
    if private.paddle_stack_time(d,h)<=now() or d>(now() at time zone 'Asia/Manila')::date+30
      then raise exception 'Club: Choose a future time within 30 days.'; end if;
    if (payload->>'end')::int not between h+1 and least(h+7,24) then
      raise exception 'Club: Choose an end time 1 to 7 hours after the start.';
    end if;
    insert into private.club_lessons(coach,day,start_hour,end_hour,fee)
      values(btrim(payload->>'name'),d,h,(payload->>'end')::int,(payload->>'fee')::int);
    return;
  end if;
  if op='reserve' then
    -- Serialize reservations across different court bookings owned by the same player.
    perform pg_advisory_xact_lock(hashtextextended('club-coach-'||actor::text,0));
    select * into b from public.bookings where id=(payload->>'booking')::uuid and user_id=actor
      and status='confirmed' and booking_type='court' for update;
    if not found then raise exception 'Club: Confirm a private court booking first.'; end if;
  end if;
  select * into strict l from private.club_lessons where id=(payload->>'id')::uuid for update;
  if private.paddle_stack_time(l.day,l.start_hour)<=now() then raise exception 'Club: Lesson already started.'; end if;
  if op='reserve' then
    if l.booking is not null or b.booking_date<>l.day or b.start_hour>l.start_hour or b.start_hour+b.duration<l.end_hour
      or (payload->>'fee')::int is distinct from l.fee then raise exception 'Club: Lesson unavailable for this booking.'; end if;
    if exists (
      select 1 from private.club_lessons other join public.bookings owner on owner.id=other.booking
      where owner.user_id=actor and other.day=l.day
        and other.start_hour<l.end_hour and other.end_hour>l.start_hour
    ) then raise exception 'Club: You already have a lesson at this time.'; end if;
    update private.club_lessons set booking=b.id where id=l.id;
  elsif op='release' then
    if l.booking is null or l.booking is distinct from (payload->>'booking')::uuid or
      (not public.is_club_staff() and not exists(select 1 from public.bookings where id=l.booking and user_id=actor))
      then raise exception 'Club: Lesson unavailable.'; end if;
    update private.club_lessons set booking=null where id=l.id;
  elsif op='remove' then
    perform private.pos_require_staff(true);
    if l.booking is not null then raise exception 'Club: Cancel the lesson before removing it.'; end if;
    delete from private.club_lessons where id=l.id;
  else raise exception 'Club: Unknown lesson action.'; end if;
end $$;

-- One point per 100 PHP on completed paid bookings and linked counter purchases.
create function private.club_wallet(actor uuid)
returns jsonb language sql stable set search_path='' as $$
  with credits as (
    select round(b.paid_amount*100) as cents from public.bookings b
      where b.user_id=actor and b.status='confirmed' and b.paid_amount>=b.total_amount
      and private.paddle_stack_time(b.booking_date,b.start_hour+b.duration)<=now()
    union all
    select s.paid_cents-s.refunded_cents from private.counter_orders o join public.pos_sales s on s.id=o.sale_id
      where o.customer_id=actor and s.kind='retail' and s.paid_cents=s.total_cents and o.cancelled_at is null
  ), summary as (
    select floor(coalesce(sum(cents),0)/10000) as earned,
      (select coalesce(sum(r.cost),0) from private.club_claims c join private.club_rewards r on r.id=c.reward
        where c.member=actor) as spent from credits
  )
  select jsonb_build_object('earned',earned,'spent',spent,'balance',earned-spent) from summary;
$$;

create function private.club_reward_action(op text,payload jsonb,actor uuid)
returns void language plpgsql set search_path='' as $$
declare r private.club_rewards; c private.club_claims;
begin
  if op='publish' then
    perform private.pos_require_staff(true);
    insert into private.club_rewards(name,cost) values(btrim(payload->>'name'),(payload->>'cost')::int);
  elsif op='retire' then
    perform private.pos_require_staff(true);
    update private.club_rewards set active=false where id=(payload->>'id')::uuid;
  elsif op='claim' then
    perform pg_advisory_xact_lock(hashtextextended('club-wallet-'||actor::text,0));
    select * into strict r from private.club_rewards where id=(payload->>'id')::uuid and active for share;
    if (private.club_wallet(actor)->>'balance')::bigint<r.cost then raise exception 'Club: Not enough points.'; end if;
    insert into private.club_claims(member,reward) values(actor,r.id);
  elsif op='cancel' then
    delete from private.club_claims where id=(payload->>'id')::uuid and member=actor and fulfilled is null;
    if not found then raise exception 'Club: Reward no longer pending.'; end if;
  elsif op='deliver' then
    perform private.pos_require_staff();
    select * into c from private.club_claims where code=upper(btrim(payload->>'code')) and fulfilled is null for update;
    if not found or c.id is distinct from (payload->>'id')::uuid then raise exception 'Club: Check the code with the player.'; end if;
    if c.member=actor then raise exception 'Club: Another staff member needs to verify this pickup.'; end if;
    if (private.club_wallet(c.member)->>'balance')::bigint<0 then raise exception 'Club: Insufficient points after a refund.'; end if;
    update private.club_claims set fulfilled=now(),staff=actor where id=c.id;
  else raise exception 'Club: Unknown reward action.'; end if;
end $$;

create function public.club_action(p_view text,p_action text,p_payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or p_action is null then raise exception 'Club: Sign in first.'; end if;
  case p_view
    when 'events' then perform private.club_event_action(p_action,p_payload,actor);
    when 'partners' then perform private.club_partner_action(p_action,p_payload,actor);
    when 'coaching' then perform private.club_coach_action(p_action,p_payload,actor);
    when 'rewards' then perform private.club_reward_action(p_action,p_payload,actor);
    else raise exception 'Club: Unknown section.';
  end case;
exception
  when unique_violation then raise exception 'Club: Already registered or reserved. Refresh and check your entries.';
  when exclusion_violation then raise exception 'Club: The coach already has a session at this time.';
  when no_data_found then raise exception 'Club: Item unavailable. Refresh to see changes.';
  when check_violation or not_null_violation then raise exception 'Club: Check the values and try again.';
end $$;

create function private.club_record(actor uuid, period text)
returns jsonb language sql stable set search_path='' as $$
  with games as materialized (
    select s.play_date,s.id as session,m.id,m.finished_at,m.started_at,m.points_for as scored,m.points_against as allowed,
      case when p.id=g.players[1] then g.players[2] when p.id=g.players[2] then g.players[1]
        when p.id=g.players[3] then g.players[4] else g.players[3] end as mate,
      case when m.points_for=m.points_against then 0
        when m.points_for>m.points_against then 10+least(5,m.points_for-m.points_against)
        else -10-least(5,m.points_against-m.points_for) end as change
    from private.paddle_stack_players p join private.paddle_stack_sessions s on s.id=p.session_id
    cross join lateral private.paddle_stack_finished_matches(s.id) m
    join private.paddle_stack_games g on g.id=m.id
    where p.user_id=actor and p.id=m.player_id and m.points_for+m.points_against>0
  ), selected as (
    select *,count(*) filter(where scored<=allowed) over(order by finished_at,id) as run
    from games where period is null or to_char(play_date,'YYYY-MM') like period||'%'
  ), team as (
    select p.name,count(*) over(partition by coalesce(p.user_id,p.id)) as played
    from selected g join private.paddle_stack_players p on p.id=g.mate
    order by played desc,g.finished_at desc limit 1
  ), trend as (
    select change,finished_at,id,greatest(0,1000+sum(change) over(order by finished_at,id)) as rating from games
    order by finished_at desc,id desc limit 12
  )
  select jsonb_build_object(
    'played',count(*),'wins',count(*) filter(where scored>allowed),'losses',count(*) filter(where scored<allowed),
    'visits',count(distinct play_date),'sessions',count(distinct session),
    'points',coalesce(sum(scored),0),'minutes',round(coalesce(sum(extract(epoch from finished_at-started_at)),0)/60),
    'streak',coalesce((select max(wins) from (select count(*) wins from selected where scored>allowed group by run) w),0),
    'partner',(select name from team),'together',(select played from team),
    'rating',(select rating from trend order by finished_at desc,id desc limit 1),
    'history',coalesce((select jsonb_agg(rating order by finished_at,id) from trend),'[]'::jsonb),
    'change',(select change from trend order by finished_at desc,id desc limit 1),
    'first',(select min(play_date) from games)
  ) from selected;
$$;
create function public.club_screen(p_view text, p_period text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  actor uuid:=auth.uid(); viewer_staff boolean:=public.is_club_staff();
  today date:=(now() at time zone 'Asia/Manila')::date; me private.club_directory;
begin
  if actor is null then raise exception 'Club: Sign in first.'; end if;
  if p_view in ('player','wrapped') then
    if p_period is not null and p_period !~ '^[0-9]{4}(-(0[1-9]|1[0-2]))?$' then raise exception 'Club: Invalid period.'; end if;
    return private.club_record(actor,p_period);
  elsif p_view='events' then
    return jsonb_build_object('events',coalesce((
      select jsonb_agg(to_jsonb(e) || jsonb_build_object(
        'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'mine',t.captain is not distinct from actor)
          order by registered,t.id) from private.club_entries t where t.event=e.id),'[]'::jsonb),
        'games',coalesce((select jsonb_agg(to_jsonb(f)-'event' order by round_no,slot)
          from private.club_fixtures f where f.event=e.id),'[]'::jsonb)
      ) order by e.state in ('final','cancelled'),e.starts,e.id)
      from private.club_events e where e.state in ('open','live') or e.starts>=today-365
    ),'[]'::jsonb));
  elsif p_view='partners' then
    select * into me from private.club_directory where member=actor;
    if not coalesce(me.visible,false) then return jsonb_build_object('visible',false,'people','[]'::jsonb); end if;
    return jsonb_build_object('visible',true,'people',coalesce((
      select jsonb_agg(jsonb_build_object('id',d.id,'name',p.nickname,'level',case when p.skill_level='intermediate' then 'low_intermediate' else p.skill_level end,
        'invite',case when i.id is not null then jsonb_build_object('id',i.id,'outgoing',i.sender=me.id,'day',i.play_date,'state',i.state) end)
        order by i.play_date nulls last,p.nickname,d.id)
      from private.club_directory d join public.player_profiles p on p.user_id=d.member
      left join private.club_invites i on (i.sender,i.recipient) in ((me.id,d.id),(d.id,me.id))
        and i.play_date>=today and i.state in ('pending','accepted')
      where d.visible and d.id<>me.id and p.nickname<>'' and p.skill_level is not null
        and not exists(select 1 from private.club_blocks where (member,blocked) in ((me.id,d.id),(d.id,me.id)))
    ),'[]'::jsonb));
  elsif p_view='coaching' then
    return jsonb_build_object('lessons',coalesce((
      select jsonb_agg(to_jsonb(l)||jsonb_build_object('customer',b.customer_name,'court',c.name)
        order by l.day,l.start_hour,l.coach)
      from private.club_lessons l left join public.bookings b on b.id=l.booking left join public.courts c on c.id=b.court_id
      where (viewer_staff or l.booking is null or b.user_id=actor)
        and private.paddle_stack_time(l.day,case when l.booking is null and not viewer_staff then l.start_hour else l.end_hour end)>now()
    ),'[]'::jsonb),'bookings',coalesce((
      select jsonb_agg(jsonb_build_object('id',b.id,'date',b.booking_date,'start',b.start_hour,'end',b.start_hour+b.duration,'court',c.name)
        order by b.booking_date,b.start_hour)
      from public.bookings b join public.courts c on c.id=b.court_id
      where b.user_id=actor and b.status='confirmed' and b.booking_type='court' and b.booking_date>=today
        and private.paddle_stack_time(b.booking_date,b.start_hour+b.duration-1)>now()
        and not exists(select 1 from private.club_lessons l where l.booking=b.id)
    ),'[]'::jsonb));
  elsif p_view='rewards' then
    return jsonb_build_object('wallet',private.club_wallet(actor),
      'rewards',coalesce((select jsonb_agg(to_jsonb(r) order by r.cost,r.name) from private.club_rewards r where r.active),'[]'::jsonb),
      'claims',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',r.name,'reward',r.id,'cost',r.cost,
        'code',case when c.member=actor and c.fulfilled is null then c.code end,'fulfilled',c.fulfilled,
        'player',coalesce(nullif(p.nickname,''),'Player')) order by c.created desc)
        from private.club_claims c join private.club_rewards r on r.id=c.reward
        left join public.player_profiles p on p.user_id=c.member
        where (viewer_staff and c.fulfilled is null) or c.member=actor),'[]'::jsonb));
  end if;
  raise exception 'Club: Unknown section.';
end $$;

revoke all on function private.club_draw(private.club_events,uuid[],int),
  private.club_event_action(text,jsonb,uuid),private.club_partner_action(text,jsonb,uuid),
  private.club_coach_action(text,jsonb,uuid),private.club_reward_action(text,jsonb,uuid),
  private.release_club_lesson(),private.club_wallet(uuid),private.club_record(uuid,text),
  public.club_action(text,text,jsonb),public.club_screen(text,text) from public,anon,authenticated;
grant execute on function public.club_action(text,text,jsonb),public.club_screen(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
