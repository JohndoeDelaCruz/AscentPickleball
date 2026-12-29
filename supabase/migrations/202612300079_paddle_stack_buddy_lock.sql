begin;

-- Zero disables new locks, NULL means unlimited. Session row locks serialize
-- membership changes with check-ins, queue moves, calls, and game results.
alter table private.paddle_stack_sessions
  add column buddy_limit integer default 0 check (buddy_limit between 0 and 50000);
alter table private.paddle_stack_players
  add column buddy_id uuid references private.paddle_stack_players(id) on delete set null,
  add constraint different_buddy check (buddy_id <> id);
create unique index paddle_stack_one_buddy on private.paddle_stack_players(buddy_id) where buddy_id is not null;

-- Keep both players at the later queue position. Reuse the queue numbers so
-- cancelled games and unrelated players retain their existing order.
create function private.paddle_stack_align_buddies(p_session uuid)
returns void language sql set search_path = '' as $$
  with ordered as (
    select p.id,
      row_number() over (order by greatest(p.queue_number, b.queue_number), p.queue_number, p.id) as place,
      row_number() over (order by p.queue_number, p.id) as original,
      p.queue_number
    from private.paddle_stack_players p
    left join private.paddle_stack_players b on b.id=p.buddy_id
    where p.session_id=p_session and p.state='waiting'
  )
  update private.paddle_stack_players p set queue_number=slot.queue_number
    from ordered player join ordered slot on player.place=slot.original
    where p.id=player.id and p.queue_number<>slot.queue_number
$$;

create function public.paddle_stack_buddy_lock(
  p_session uuid, p_action text, p_first uuid default null, p_second uuid default null,
  p_limit integer default null, p_expected_limit integer default 0
) returns void language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  pair_count integer;
begin
  if public.is_staff() is not true then
    raise exception 'Paddle Stack: Manager or owner access is required for Buddy Lock.';
  end if;
  select * into session from private.paddle_stack_sessions where id=p_session for update;
  if not found or session.closed_at is not null or
      clock_timestamp() >= private.paddle_stack_time(session.play_date,session.end_hour) then
    raise exception 'Paddle Stack: The waiting queue is closed.';
  end if;
  select count(*) into pair_count from private.paddle_stack_players
    where session_id=p_session and id < buddy_id;
  if p_action='configure' then
    if session.buddy_limit is distinct from p_expected_limit then
      raise exception 'Paddle Stack: Buddy Lock settings changed. Review the current limit.';
    end if;
    if p_limit is not null and p_limit not between 0 and 50000 then
      raise exception 'Paddle Stack: Choose a valid pair limit.';
    end if;
    if pair_count > p_limit then
      raise exception 'Paddle Stack: Unlock pairs before lowering the limit or turning Buddy Lock off.';
    end if;
    update private.paddle_stack_sessions set buddy_limit=p_limit where id=p_session;
    return;
  end if;
  if p_first is null or p_second is null or p_first=p_second then
    raise exception 'Paddle Stack: Choose two different players.';
  end if;
  if p_action='lock' then
    if session.buddy_limit=0 then raise exception 'Paddle Stack: Turn on Buddy Lock first.'; end if;
    if pair_count >= session.buddy_limit then raise exception 'Paddle Stack: The pair limit has been reached.'; end if;
    if (select count(*) from private.paddle_stack_players where session_id=p_session
       and id in (p_first,p_second) and state='waiting' and buddy_id is null) <> 2 then
      raise exception 'Paddle Stack: Choose two unpaired players still waiting in this session.';
    end if;
    update private.paddle_stack_players set buddy_id=case when id=p_first then p_second else p_first end
      where session_id=p_session and id in (p_first,p_second);
    perform private.paddle_stack_align_buddies(p_session);
  elsif p_action='unlock' then
    if (select count(*) from private.paddle_stack_players where session_id=p_session
        and (id,buddy_id) in ((p_first,p_second),(p_second,p_first)) and state in ('waiting','resting')) <> 2 then
      raise exception 'Paddle Stack: Unlock a current pair between games.';
    end if;
    update private.paddle_stack_players set buddy_id=null where session_id=p_session and id in (p_first,p_second);
  else
    raise exception 'Paddle Stack: Choose a valid Buddy Lock action.';
  end if;
end;
$$;
revoke all on function public.paddle_stack_buddy_lock(uuid,text,uuid,uuid,int,int) from public, anon, authenticated;
grant execute on function public.paddle_stack_buddy_lock(uuid,text,uuid,uuid,int,int) to authenticated;
revoke all on function private.paddle_stack_align_buddies(uuid) from public, anon, authenticated;

-- The first six contain at most 15 four-player combinations. Choose the earliest
-- complete group in queue order without splitting any pair at the cutoff.
create function private.paddle_stack_buddy_lineup(p_pool uuid[])
returns uuid[] language sql stable set search_path = '' as $$
  with pool as materialized (
    select p.id, p.buddy_id, q.pos from unnest(p_pool) with ordinality q(id,pos)
    join private.paddle_stack_players p on p.id=q.id
  )
  select ids.lineup
  from pool a join pool b on b.pos>a.pos join pool c on c.pos>b.pos join pool d on d.pos>c.pos
  cross join lateral (select array[a.id,b.id,c.id,d.id] as lineup) ids
  where array_remove(array[a.buddy_id,b.buddy_id,c.buddy_id,d.buddy_id],null) <@ ids.lineup
  order by a.pos,b.pos,c.pos,d.pos limit 1
$$;
revoke all on function private.paddle_stack_buddy_lineup(uuid[]) from public, anon, authenticated;

-- Preserve the original skill and variety algorithm whenever the candidate
-- pool is unpaired, and the original four-player team selection for singles.
create or replace function private.paddle_stack_next_players(p_session uuid)
returns uuid[] language sql stable set search_path = '' as $$
  with pool as (
    select array(
      select p.id from private.paddle_stack_players p
      where p.session_id=p_session and p.state='waiting'
      order by p.queue_number,p.id limit 6
    ) as ids
  )
  select case
    when cardinality(pool.ids)<=4 then pool.ids
    when exists(select 1 from private.paddle_stack_players p where p.id=any(pool.ids) and p.buddy_id is not null)
      then private.paddle_stack_buddy_lineup(pool.ids)
    when not exists (
      select 1 from private.paddle_stack_games g
      where g.session_id=p_session and g.finished_at is not null and g.voided_at is null
        and cardinality(g.points)>0 and g.players && pool.ids
    ) then pool.ids[1:4]
    else (select matchup.lineup from private.paddle_stack_choose_match(p_session,pool.ids) matchup)
  end from pool
$$;

-- This trigger covers automatic, selected and custom calls, including older clients.
create or replace function private.paddle_stack_pair_game()
returns trigger language plpgsql set search_path = '' as $$
declare
  pair record;
  locked_team uuid[];
begin
  for pair in select p.id, p.buddy_id from private.paddle_stack_players p
      where p.session_id=new.session_id and p.id=any(new.players) and p.buddy_id is not null
      order by array_position(new.players,p.id) loop
    if not (pair.buddy_id=any(new.players)) then
      raise exception 'Paddle Stack: Select both buddies or unlock the pair first.';
    end if;
    if new.manually_paired and
       (array_position(new.players,pair.id)<=2) <> (array_position(new.players,pair.buddy_id)<=2) then
      raise exception 'Paddle Stack: Buddies must be teammates. Unlock the pair to split them.';
    end if;
    if locked_team is null then locked_team:=array[pair.id,pair.buddy_id]; end if;
  end loop;
  if not new.manually_paired then
    if locked_team is not null then
      new.players:=locked_team || array_remove(array_remove(new.players,locked_team[1]),locked_team[2]);
    else
      select matchup.teams into new.players
        from private.paddle_stack_choose_match(new.session_id,new.players) matchup;
    end if;
  end if;
  return new;
end;
$$;

-- Draw whole pairs as one entry in the opening shuffle. Keep the existing
-- seeded shuffle for sessions without locked players.
create or replace function private.paddle_stack_randomize_waiting(p_session uuid,p_require_change boolean)
returns uuid[] language plpgsql set search_path = '' as $$
declare
  waiting_players uuid[];
  queue_numbers bigint[];
  shuffled_players uuid[];
  paired boolean;
begin
  select array_agg(p.id order by p.queue_number,p.id), array_agg(p.queue_number order by p.queue_number,p.id),
    bool_or(p.buddy_id is not null)
  into waiting_players,queue_numbers,paired
  from private.paddle_stack_players p where p.session_id=p_session and p.state='waiting';

  loop
    if paired then
      with groups as materialized (
        select array_agg(p.id order by p.queue_number,p.id) as members, random() as draw
        from private.paddle_stack_players p where p.session_id=p_session and p.state='waiting'
        group by least(p.id,p.buddy_id)
      )
      select array_agg(m.id order by g.draw,m.pos) into shuffled_players
        from groups g cross join lateral unnest(g.members) with ordinality m(id,pos);
      if cardinality(waiting_players)=2 then exit; end if;
    else
      select array_agg(player_id order by random()) into shuffled_players from unnest(waiting_players) as player_id;
    end if;
    exit when not p_require_change or shuffled_players is distinct from waiting_players;
  end loop;
  update private.paddle_stack_players p set queue_number=shuffled.queue_number
    from unnest(shuffled_players,queue_numbers) as shuffled(id,queue_number)
    where p.id=shuffled.id;
  return shuffled_players;
end;
$$;

-- Retain all existing permission, scorekeeper and booking checks.
create function pg_temp.patch_buddy(target regprocedure, original text, replacement text, occurrences int default 1)
returns void language plpgsql as $$
declare definition text := pg_get_functiondef(target);
begin
  if array_length(string_to_array(definition,original),1) is distinct from occurrences+1 then
    raise exception 'Unexpected patch locations in %', target;
  end if;
  execute replace(definition,original,replacement);
end;
$$;

do $$
declare
  manage regprocedure := 'public.paddle_stack_manage(uuid,text,integer,uuid,text,uuid[],text)';
  move regprocedure := 'public.paddle_stack_move_player(uuid,uuid,text,text,uuid,uuid[])';
  board regprocedure := 'public.get_paddle_stack(uuid,uuid,boolean)';
begin
  perform pg_temp.patch_buddy(manage,
    $old$where id = p_player and session_id = p_session and state = 'waiting';$old$,
    $new$where (id = p_player or buddy_id = p_player) and session_id = p_session and state = 'waiting';$new$);
  perform pg_temp.patch_buddy(manage,
    $old$where id = p_player and session_id = p_session and state = 'resting';$old$,
    $new$where (id = p_player or buddy_id = p_player) and session_id = p_session and state = 'resting';$new$);
  perform pg_temp.patch_buddy(manage,
    $old$when 'leave' then$old$,
    $new$when 'leave' then
      update private.paddle_stack_players set buddy_id=null
        where session_id=p_session and (id=p_player or buddy_id=p_player) and state in ('waiting','resting');$new$);
  perform pg_temp.patch_buddy(manage,
    $old$next_players := (private.paddle_stack_randomize_waiting(p_session, false))[1:4];$old$,
    $new$perform private.paddle_stack_randomize_waiting(p_session,false);
          next_players := private.paddle_stack_next_players(p_session);$new$);
  perform pg_temp.patch_buddy(manage,
    'update private.paddle_stack_sessions set closed_at = now()',
    $new$update private.paddle_stack_players set buddy_id=null where session_id=p_session and buddy_id is not null;
      update private.paddle_stack_sessions set closed_at = now()$new$);

  -- A locked player cannot be dragged independently. Moving a single into
  -- the middle of a pair keeps both buddies behind that single.
  perform pg_temp.patch_buddy(move,
    $old$if p_to = 'resting' then$old$,
    $new$if exists(select 1 from private.paddle_stack_players where id=p_player and buddy_id is not null) then
    raise exception 'Paddle Stack: Unlock the pair before moving one player.';
  end if;
  if p_to = 'resting' then$new$);
  perform pg_temp.patch_buddy(move,
    'where p.id = ordered.id and p.session_id = p_session;',
    $new$where p.id = ordered.id and p.session_id = p_session;
  perform private.paddle_stack_align_buddies(p_session);$new$);

  -- Public boards receive only the partner reference for visible waiting
  -- players. Staff can also manage active and resting pairs.
  perform pg_temp.patch_buddy(board,
    $old$jsonb_build_object('id', p.id, 'name', p.name)$old$,
    $new$jsonb_build_object('id', p.id, 'name', p.name)
      || case when p.buddy_id is null then '{}'::jsonb else jsonb_build_object('buddy_id',p.buddy_id) end$new$,2);
  perform pg_temp.patch_buddy(board,
    $old$jsonb_build_object('player_stats', private.paddle_stack_waiting_stats(session.id))$old$,
    $new$jsonb_build_object('player_stats', private.paddle_stack_waiting_stats(session.id),
      'buddy_limit',session.buddy_limit,
      'buddy_pairs',coalesce((select jsonb_agg(jsonb_build_object(
        'first',jsonb_build_object('id',p.id,'name',p.name),
        'second',jsonb_build_object('id',b.id,'name',b.name),
        'state',p.state) order by p.queue_number,p.id)
        from private.paddle_stack_players p join private.paddle_stack_players b on b.id=p.buddy_id
        where p.session_id=session.id and p.id<b.id),'[]'::jsonb))$new$);

  perform pg_temp.patch_buddy('private.paddle_stack_game_view(private.paddle_stack_games)',
    $old$from unnest(p_game.points) as point;$old$,
    $new$ || coalesce((
      select jsonb_build_object('buddy_teams',jsonb_agg(case when p.id=p_game.players[1] then 'a' else 'b' end))
        from private.paddle_stack_players p
        where p_game.finished_at is null and p.id in (p_game.players[1],p_game.players[3]) and p.buddy_id is not null
        having count(*)>0
      ),'{}'::jsonb)
    from unnest(p_game.points) as point;$new$);
end;
$$;
drop function pg_temp.patch_buddy(regprocedure,text,text,int);
notify pgrst, 'reload schema';
commit;
