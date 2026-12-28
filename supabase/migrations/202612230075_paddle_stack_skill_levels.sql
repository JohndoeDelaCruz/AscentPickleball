begin;

-- Keep accepting legacy Intermediate while older clients and saved profiles use it.
alter table public.player_profiles
  drop constraint player_profiles_skill_level_check,
  add constraint player_profiles_skill_level_check
    check (skill_level in ('beginner', 'novice', 'low_intermediate', 'high_intermediate', 'advanced', 'intermediate'));

alter table private.paddle_stack_players
  drop constraint paddle_stack_players_skill_level_check,
  add constraint paddle_stack_players_skill_level_check
    check (skill_level in ('beginner', 'novice', 'low_intermediate', 'high_intermediate', 'advanced', 'intermediate'));

create or replace function public.paddle_stack_manage(
  p_session uuid, p_action text, p_court int default null, p_player uuid default null,
  p_name text default null, p_expected uuid[] default null, p_skill text default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  next_players uuid[];
  score_key uuid;
  player_name text := btrim(p_name);
  venue jsonb;
  current_time_pht timestamptz := now();
begin
  perform private.pos_require_staff();
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found or session.closed_at is not null or current_time_pht >= private.paddle_stack_time(session.play_date, session.end_hour + 2) then
    raise exception 'Paddle Stack: This session is closed.';
  end if;
  if p_skill is not null and p_skill not in ('beginner', 'novice', 'low_intermediate', 'high_intermediate', 'advanced', 'intermediate') then
    raise exception 'Paddle Stack: Choose a valid skill level.';
  end if;

  case p_action
    when 'check_in' then
      if current_time_pht >= private.paddle_stack_time(session.play_date, session.end_hour) then
        raise exception 'Paddle Stack: Check-in has ended.';
      end if;
      if p_player is null or player_name is null or char_length(player_name) not between 2 and 40
        or player_name ~ '[[:cntrl:]]' then
        raise exception 'Paddle Stack: Enter a display name of 2 to 40 characters.';
      end if;
      if exists (select 1 from private.paddle_stack_players p where p.id = p_player
        and p.session_id = p_session and p.name = player_name) then return null; end if;
      if session.capacity is not null and session.capacity <= (
        select count(*) from private.paddle_stack_players p where p.session_id = p_session and p.state <> 'left'
      ) then
        raise exception 'Paddle Stack: This session has reached its player limit.';
      end if;
      insert into private.paddle_stack_players(id, session_id, name, skill_level)
        values (p_player, p_session, player_name, p_skill);
    when 'set_skill' then
      update private.paddle_stack_players set skill_level = p_skill
      where id = p_player and session_id = p_session and state in ('waiting', 'resting')
        and current_time_pht < private.paddle_stack_time(session.play_date, session.end_hour);
      if not found then
        raise exception 'Paddle Stack: Only waiting or resting players can change skill level during check-in or open play.';
      end if;
    when 'pause' then
      update private.paddle_stack_players set state = 'resting'
        where id = p_player and session_id = p_session and state = 'waiting';
    when 'rejoin' then
      if current_time_pht >= private.paddle_stack_time(session.play_date, session.end_hour) then
        raise exception 'Paddle Stack: This session has ended.';
      end if;
      update private.paddle_stack_players
        set state = 'waiting', queue_number = nextval('private.paddle_stack_queue_number')
        where id = p_player and session_id = p_session and state = 'resting';
    when 'leave' then
      update private.paddle_stack_players set state = 'left'
        where id = p_player and session_id = p_session and state in ('waiting', 'resting');
    when 'call', 'call_selected', 'call_custom' then
      if p_action in ('call_selected', 'call_custom') and public.is_staff() is not true then
        raise exception 'Paddle Stack: Manager or owner access is required to pick players.';
      end if;
      if current_time_pht < private.paddle_stack_time(session.play_date, session.start_hour)
         or current_time_pht >= private.paddle_stack_time(session.play_date, session.end_hour) then
        raise exception 'Paddle Stack: Call games during the scheduled open-play hours.';
      end if;
      select to_jsonb(v) into venue from public.venue_settings v where v.id for share;
      perform pg_advisory_xact_lock(hashtextextended('ascent-session:' || session.play_date::text, 0));
      if not exists (select 1 from public.resolve_schedule_blocks(venue, session.play_date) b
        where b.kind = 'open_play' and (b.start_hour, b.end_hour) = (session.start_hour, session.end_hour)) then
        raise exception 'Paddle Stack: The open-play schedule has changed.';
      end if;
      if not exists (select 1 from private.paddle_stack_courts c join public.courts v on v.id = c.court_id
        where c.session_id = p_session and c.court_id = p_court and v.active) then
        raise exception 'Paddle Stack: Choose an active court for this session.';
      end if;
      if exists (select 1 from private.paddle_stack_games g join private.paddle_stack_sessions s on s.id = g.session_id
        where g.court_id = p_court and g.finished_at is null and s.closed_at is null
          and now() < private.paddle_stack_time(s.play_date, s.end_hour + 2)) then
        raise exception 'Paddle Stack: Finish the current game on this court first.';
      end if;
      if exists (select 1 from public.bookings b where b.booking_date = session.play_date and b.court_id = p_court
        and b.status in ('awaiting_payment', 'awaiting_verification', 'confirmed', 'blocked')
        and (b.status <> 'awaiting_payment' or b.hold_expires_at > now())
        and b.start_hour < session.end_hour and b.start_hour + b.duration > session.start_hour) then
        raise exception 'Paddle Stack: This court has a conflicting booking or block.';
      end if;
      if p_action in ('call_selected', 'call_custom') then
        if coalesce(cardinality(p_expected), 0) <> 4 or array_ndims(p_expected) <> 1 then
          raise exception 'Paddle Stack: Pick four waiting players.';
        end if;
        if (select count(*) from private.paddle_stack_players p
          where p.session_id = p_session and p.state = 'waiting' and p.id = any(p_expected)) <> 4 then
          raise exception 'Paddle Stack: Pick four different players who are still waiting in this session.';
        end if;
        next_players := array(select unnest(p_expected));
      else
        next_players := private.paddle_stack_next_players(p_session);
        if coalesce(cardinality(next_players), 0) <> 4 then
          raise exception 'Paddle Stack: Four players must be waiting to call a game.';
        end if;
        if next_players is distinct from p_expected then
          raise exception 'Paddle Stack: The queue changed. Check who is up next before calling.';
        end if;
        -- Serialize the opening draw with check-ins and other court calls.
        if not exists (select 1 from private.paddle_stack_games where session_id = p_session) then
          next_players := (private.paddle_stack_randomize_waiting(p_session, false))[1:4];
        end if;
      end if;
      -- Custom lineups store Team A first and Team B second.
      insert into private.paddle_stack_games(session_id, court_id, players, manually_paired)
        values (p_session, p_court, next_players, p_action = 'call_custom');
      update private.paddle_stack_players set state = 'playing' where id = any(next_players);
    when 'assign', 'revoke' then
      update private.paddle_stack_courts
        set score_key = case when p_action = 'assign' then gen_random_uuid() else null end
        where session_id = p_session and court_id = p_court
        returning paddle_stack_courts.score_key into score_key;
      if not found then raise exception 'Paddle Stack: Choose a court for this session.'; end if;
      return score_key;
    when 'close' then
      if exists (select 1 from private.paddle_stack_games where session_id = p_session and finished_at is null) then
        raise exception 'Paddle Stack: Finish the games on court before closing the session.';
      end if;
      update private.paddle_stack_sessions set closed_at = now() where id = p_session;
    else
      raise exception 'Paddle Stack: Choose a valid queue action.';
  end case;
  return null;
end;
$$;

create or replace function private.paddle_stack_choose_match(p_session uuid, p_pool uuid[])
returns table (lineup uuid[], teams uuid[])
language sql stable set search_path = '' as $$
  with candidates as materialized (
    select p.id, candidate.position,
      case p.skill_level
        when 'beginner' then 1
        when 'novice' then 2
        when 'high_intermediate' then 4
        when 'advanced' then 5
        else 3 -- Low Intermediate, legacy Intermediate, or unrated
      end as skill
    from unnest(p_pool) with ordinality as candidate(id, position)
    join private.paddle_stack_players p on p.id = candidate.id and p.session_id = p_session
  ), scored_games as materialized (
    select g.id, g.players, g.finished_at, g.started_at,
      sign(cardinality(array_positions(g.points, 1::smallint)) - cardinality(array_positions(g.points, 2::smallint))) as result
    from private.paddle_stack_games g
    where g.session_id = p_session and g.players && p_pool
      and g.finished_at is not null and g.voided_at is null and cardinality(g.points) > 0
  ), appearances as materialized (
    select c.id as player_id, g.players, member.position <= 2 as team_a,
      case when member.position <= 2 then g.result else -g.result end as result,
      row_number() over (partition by c.id order by g.finished_at desc, g.started_at desc, g.id desc) as recency
    from scored_games g
    cross join lateral unnest(g.players) with ordinality as member(id, position)
    join candidates c on c.id = member.id
  ), roles as materialized (
    select a.player_id, peer.id as peer_id, a.team_a = (peer.position <= 2) as teamed,
      count(*) as encounters, min(a.recency) as last_encounter
    from appearances a
    cross join lateral unnest(a.players) with ordinality as peer(id, position)
    where peer.id <> a.player_id
    group by a.player_id, peer.id, teamed
  ), coverage as (
    -- Each player has one teammate and two opponents per game. Give the two roles equal total weight.
    select player_id,
      sum((encounters - 1) * case when teamed then 2 else 1 end)::numeric /
        sum(encounters * case when teamed then 2 else 1 end) as repeat_share
    from roles group by player_id
  ), players as materialized (
    select c.*, coalesce(a.result, 0) as last_result, coalesce(v.repeat_share, 0) as repeat_share
    from candidates c
    left join appearances a on a.player_id = c.id and a.recency = 1
    left join coverage v on v.player_id = c.id
  ), matchups as (
    select array[a.id, b.id, c.id, d.id] as lineup, array[c.position, d.position] as queue_order,
      split.teams, split.order_in_lineup, abs(split.skill_difference) as skill_gap, abs(split.result_difference) as result_gap
    from players a
    join players b on b.position = 2
    join players c on c.position >= 3
    join players d on d.position > c.position
    cross join lateral (values
      (array[a.id, b.id, c.id, d.id], 1,
        a.skill + b.skill - c.skill - d.skill, a.last_result + b.last_result - c.last_result - d.last_result),
      (array[a.id, c.id, b.id, d.id], 2,
        a.skill + c.skill - b.skill - d.skill, a.last_result + c.last_result - b.last_result - d.last_result),
      (array[a.id, d.id, b.id, c.id], 3,
        a.skill + d.skill - b.skill - c.skill, a.last_result + d.last_result - b.last_result - c.last_result)
    ) split(teams, order_in_lineup, skill_difference, result_difference)
    where a.position = 1
  )
  select m.lineup, m.teams
  from matchups m
  cross join lateral (
    select count(*) as repeat_group
    from scored_games g where g.players @> m.lineup
  ) groups
  cross join lateral (
    select coalesce(sum(weight.value) filter (where r.encounters is null), 0) as first_encounters,
      coalesce(sum(weight.value * p.repeat_share) filter (where r.encounters is null), 0) as variety_for_players_with_repeats,
      coalesce(sum(weight.value) filter (where r.last_encounter = 1), 0) as immediate_repeats,
      coalesce(sum(weight.value * r.encounters), 0) as total_repeats
    from unnest(m.teams) with ordinality as member(id, position)
    join players p on p.id = member.id
    cross join unnest(m.teams) with ordinality as peer(id, position)
    cross join lateral (values ((member.position <= 2) = (peer.position <= 2))) as relationship(teamed)
    cross join lateral (values (case when relationship.teamed then 2 else 1 end)) as weight(value)
    left join roles r on r.player_id = member.id and r.peer_id = peer.id and r.teamed = relationship.teamed
    where peer.id <> member.id
  ) variety
  -- The first two queue positions are protected by the candidate combinations above.
  -- Keep the existing skill tolerance, then maximize first-time teammates and opponents.
  order by greatest(m.skill_gap - 2, 0), variety.first_encounters desc, variety.variety_for_players_with_repeats desc,
    groups.repeat_group, variety.immediate_repeats, variety.total_repeats,
    m.queue_order, m.skill_gap, m.result_gap, m.order_in_lineup
  limit 1;
$$;

notify pgrst, 'reload schema';
commit;
