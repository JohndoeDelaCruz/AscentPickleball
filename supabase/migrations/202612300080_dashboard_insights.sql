begin;

-- Return only unavailable private hours, never booking identities or payment data.
-- One read covers the same 31-day window as get_availability.
create function public.court_busy_window()
returns jsonb language sql stable security definer set search_path = '' as $$
  with local_day as (select (now() at time zone 'Asia/Manila')::date as today)
  select jsonb_build_object('today',today,'days',coalesce((
    select jsonb_object_agg(day,slots) from (
      select booking_date as day,jsonb_agg(jsonb_build_object(
        'court_id',court_id,'start_hour',start_hour,'duration',duration,'status','blocked')) as slots
      from public.bookings where booking_date between today and today + 30
        and court_id is not null and (status in ('confirmed','blocked','awaiting_verification')
        or (status='awaiting_payment' and hold_expires_at>now()))
      group by booking_date
    ) grouped
  ),'{}'::jsonb)) from local_day;
$$;

-- Preserve the installed game serializer, including optional Buddy Lock metadata.
do $$
declare src text := pg_get_functiondef('private.paddle_stack_game_view(private.paddle_stack_games)'::regprocedure);
begin
  if strpos(src, '''finished_at'', p_game.finished_at') = 0 then raise exception 'Unexpected game serializer'; end if;
  execute replace(src,'''finished_at'', p_game.finished_at',
    '''started_at'', p_game.started_at, ''finished_at'', p_game.finished_at');
end $$;

-- Session-scoped player IDs stay private to the caller. Never match on nicknames.
create function public.my_play_insights(p_session uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as materialized (
    select p.id,p.session_id,s.play_date,s.start_hour
    from private.paddle_stack_players p join private.paddle_stack_sessions s on s.id=p.session_id
    where p.user_id=(select auth.uid()) and (p_session is null or p.session_id=p_session)
  ), scores as materialized (
    select me.session_id,me.play_date,me.start_hour,me.id as me,m.id,m.finished_at,
      m.points_for as scored,m.points_against as conceded,m.opponent_ids
    from mine me cross join lateral private.paddle_stack_finished_matches(me.session_id) m
    where m.player_id=me.id and m.points_for+m.points_against>0
  ), recent as (
    select session_id from scores order by play_date desc,start_hour desc,finished_at desc limit 1
  ), games as materialized (
    select s.*,g.players from scores s join private.paddle_stack_games g using(id,session_id)
    where s.session_id=(select session_id from recent)
  ), people as (
    select p.id,p.name,p.id=any(g.opponent_ids) as opponent,count(*) as played,
      count(*) filter(where scored>conceded) as wins,count(*) filter(where scored<conceded) as losses
    from games g cross join lateral unnest(g.players) other(id)
    join private.paddle_stack_players p on p.id=other.id where p.id<>g.me
    group by p.id,p.name,p.id=any(g.opponent_ids)
  ), months as (
    select to_char(play_date,'YYYY-MM') as month,count(*) as played,count(*) filter(where scored>conceded) as wins
    from scores where p_session is null and play_date >= date_trunc('month',now() at time zone 'Asia/Manila')::date - interval '5 months'
    group by 1
  )
  select jsonb_build_object(
    'player', (select id from mine where session_id=p_session limit 1),
    'months', coalesce((select jsonb_agg(to_jsonb(m) order by month) from months m),'[]'::jsonb),
    'session', (select session_id from recent),
    'date', (select max(play_date) from games),
    'games', coalesce((select jsonb_agg(jsonb_build_object('id',id,'for',scored,'against',conceded) order by finished_at,id) from games),'[]'::jsonb),
    'people', coalesce((select jsonb_agg(to_jsonb(p) order by played desc,wins desc,name,id) from people p),'[]'::jsonb)
  );
$$;

create table private.collection_goal (
  singleton boolean primary key default true check(singleton),
  cents bigint not null check(cents between 0 and 10000000000)
);
alter table private.collection_goal enable row level security;
revoke all on private.collection_goal from public, anon, authenticated;

create function public.set_collection_goal(p_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.pos_require_staff(true);
  insert into private.collection_goal(cents) values (p_cents)
    on conflict(singleton) do update set cents=excluded.cents;
end;
$$;

create function public.staff_day_insights(p_date date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  first_day date := date_trunc('month',p_date)::date;
  previous_day date := (first_day - interval '1 month')::date;
  prior_end date := least(first_day,previous_day+(p_date-first_day)+1);
begin
  perform private.pos_require_staff();
  if p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then
    raise exception 'Choose a valid report date.';
  end if;
  return (
    with entries as (
      select created_at,amount_cents as cents from public.pos_payments
        where created_at>=previous_day::timestamp at time zone 'Asia/Manila' and created_at<(p_date+1)::timestamp at time zone 'Asia/Manila'
      union all
      select created_at,-amount_cents from public.pos_refunds
        where created_at>=previous_day::timestamp at time zone 'Asia/Manila' and created_at<(p_date+1)::timestamp at time zone 'Asia/Manila'
    ), hourly as (
      select (created_at at time zone 'Asia/Manila')::date as day,
        extract(hour from created_at at time zone 'Asia/Manila')::int as hour,sum(cents) as net from entries group by 1,2
    )
    select jsonb_build_object(
      'target',(select cents from private.collection_goal),
      'month',coalesce(sum(net) filter(where day>=first_day),0),
      'prior',coalesce(sum(net) filter(where day<prior_end),0),
      'hours',coalesce(jsonb_agg(to_jsonb(h)) filter(where day>=p_date-6),'[]'::jsonb),
      'playing',array(select distinct g.court_id from private.paddle_stack_games g
        join private.paddle_stack_sessions s on s.id=g.session_id
        where g.finished_at is null and s.closed_at is null and s.play_date=p_date
          and now()<private.paddle_stack_time(s.play_date,s.end_hour+2)),
      'schedule',(select jsonb_agg(jsonb_build_object('start',b.start_hour,'end',b.end_hour,
        'kind',b.kind,'court_ids',b.court_ids)) from public.venue_settings v
        cross join lateral private.court_schedule(to_jsonb(v),p_date) b where v.id)
    ) from hourly h
  );
end;
$$;

revoke all on function public.court_busy_window(),public.my_play_insights(uuid),public.staff_day_insights(date),
 public.set_collection_goal(bigint) from public,anon,authenticated;
grant execute on function public.court_busy_window() to anon,authenticated;
grant execute on function public.my_play_insights(uuid),public.staff_day_insights(date),
 public.set_collection_goal(bigint) to authenticated;
notify pgrst,'reload schema';
commit;
