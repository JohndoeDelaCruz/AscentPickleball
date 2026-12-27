begin;

alter table public.bookings
  drop constraint booking_kind_valid,
  add constraint booking_kind_valid check (
    (booking_type = 'court' and court_id is not null and duration between 1 and 7 and participant_count = 1)
    or (booking_type = 'open_play' and court_id is null and duration between 1 and 24 and status <> 'blocked')
  );

-- Preserve the current reservation, pricing, and staff permission checks installed
-- by the court management, membership, and account-first walk-in migrations.
do $$
declare
  target regprocedure;
  definition text;
begin
  foreach target in array array[
    'public.quote_court_total(integer,integer)'::regprocedure,
    'public.quote_schedule_total(jsonb,date,integer,integer)'::regprocedure,
    'private.reserve_scheduled_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text)'::regprocedure,
    'public.get_private_booking_member_discount(date,integer,integer)'::regprocedure,
    'public.pos_quote_member_walk_in(uuid,date,integer,integer,integer)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if strpos(definition, 'p_duration not between 1 and 4') > 0 then
      execute replace(definition, 'p_duration not between 1 and 4', 'p_duration not between 1 and 7');
    elsif strpos(definition, 'p_duration between 1 and 4') > 0 then
      execute replace(definition, 'p_duration between 1 and 4', 'p_duration between 1 and 7');
    else
      raise exception 'Expected four-hour court limit missing in %', target;
    end if;
  end loop;
end;
$$;

commit;
