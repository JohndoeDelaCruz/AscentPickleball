begin;

-- Only publish counts for today's scheduled, open sessions. No player or board IDs.
create function public.open_play_attendance()
returns table (play_date date, start_hour int, end_hour int, capacity int, checked_in int)
language sql stable security definer set search_path = '' as $$
  select s.play_date, s.start_hour, s.end_hour, s.capacity,
    (select count(*)::int from private.paddle_stack_players p
     where p.session_id = s.id and p.state <> 'left')
  from private.paddle_stack_sessions s
  where s.play_date = (now() at time zone 'Asia/Manila')::date
    and s.closed_at is null
    and now() < private.paddle_stack_time(s.play_date, s.end_hour + 2)
    and exists (
      select 1 from public.venue_settings v
      cross join lateral public.resolve_schedule_blocks(to_jsonb(v), s.play_date) b
      where v.id and b.kind = 'open_play'
        and (b.start_hour, b.end_hour) = (s.start_hour, s.end_hour)
    )
  order by s.start_hour;
$$;

revoke all on function public.open_play_attendance() from public;
grant execute on function public.open_play_attendance() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
