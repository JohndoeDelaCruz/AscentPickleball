-- Preserve the existing hour unit: 22.5 means 22:30. A numeric column without
-- a scale lets the check reject 22.49 rather than rounding it to a valid time.
begin;
set local search_path = public, extensions, pg_catalog;

drop trigger release_club_lesson on public.bookings;
alter table public.bookings
  drop constraint no_overlapping_court_bookings,
  drop constraint bookings_start_hour_check,
  drop constraint booking_kind_valid,
  alter column start_hour type numeric,
  alter column duration type numeric;
alter table public.bookings
  add constraint bookings_start_hour_check check (start_hour between 0 and 23.5 and mod(start_hour,0.5)=0),
  add constraint booking_kind_valid check (
    mod(duration,0.5)=0 and (
      (booking_type='court' and court_id is not null and duration between 1 and 7 and participant_count=1)
      or (booking_type='open_play' and court_id is null and duration between 0.5 and 24 and status<>'blocked')
    )
  ),
  add constraint no_overlapping_court_bookings exclude using gist
    (court_id with =, booking_date with =, numrange(start_hour,start_hour+duration,'[)') with &&)
    where (status in ('awaiting_payment','awaiting_verification','confirmed','blocked'));

create trigger release_club_lesson after update of status,booking_date,start_hour,duration,booking_type on public.bookings
  for each row execute function private.release_club_lesson();

alter table private.paddle_stack_sessions
  drop constraint paddle_stack_sessions_start_hour_check,
  drop constraint paddle_stack_sessions_check,
  alter column start_hour type numeric,
  alter column end_hour type numeric;
alter table private.paddle_stack_sessions
  add constraint paddle_stack_sessions_start_hour_check check (start_hour between 0 and 23.5 and mod(start_hour,0.5)=0),
  add constraint paddle_stack_sessions_check check (end_hour>start_hour and end_hour<=24 and mod(end_hour,0.5)=0);

alter table private.club_lessons
  drop constraint club_lessons_lower_day_int4range_excl,
  alter column start_hour type numeric,
  alter column end_hour type numeric;
alter table private.club_lessons
  add constraint lesson_half_hours check (mod(start_hour,0.5)=0 and mod(end_hour,0.5)=0),
  add constraint club_lessons_coach_time_excl exclude using gist
    (lower(coach) with =, day with =, numrange(start_hour,end_hour,'[)') with &&);

alter table public.venue_settings
  drop constraint venue_settings_opening_hour_check,
  drop constraint venue_settings_closing_hour_check,
  drop constraint venue_settings_evening_start_hour_check,
  drop constraint open_play_valid_hours,
  alter column opening_hour type numeric,
  alter column closing_hour type numeric,
  alter column evening_start_hour type numeric,
  alter column weekend_court_end_hour type numeric,
  alter column open_play_start_hour type numeric,
  alter column open_play_end_hour type numeric;
alter table public.venue_settings
  add constraint venue_settings_opening_hour_check check (opening_hour between 0 and 23.5 and mod(opening_hour,0.5)=0),
  add constraint venue_settings_closing_hour_check check (closing_hour between 0.5 and 24 and mod(closing_hour,0.5)=0),
  add constraint venue_settings_evening_start_hour_check check (evening_start_hour between 0.5 and 23.5 and mod(evening_start_hour,0.5)=0),
  add constraint open_play_valid_hours check (
    open_play_start_hour between 0 and 23.5 and open_play_end_hour between 0.5 and 24
    and open_play_end_hour>open_play_start_hour and weekend_court_end_hour between 0 and open_play_start_hour
    and mod(open_play_start_hour,0.5)=0 and mod(open_play_end_hour,0.5)=0 and mod(weekend_court_end_hour,0.5)=0
    and (not open_play_enabled or (opening_hour is not null and closing_hour is not null
      and weekend_court_end_hour>=opening_hour and open_play_end_hour<=closing_hour))
  );

-- PostgreSQL cannot replace a function's argument or result types in place.
-- Remove only the old signatures, so PostgREST never sees ambiguous overloads.
drop function public.get_availability(date);
drop function public.create_booking(integer,date,integer,integer,text,text);
drop function public.quote_court_total(integer,integer);
drop function public.staff_create_booking(integer,date,integer,integer,text,text,boolean);
drop function public.get_open_play_availability(date);
drop function public.staff_record_booking(text,date,text,text,integer,integer,integer,integer,boolean,text,text);
drop function public.reserve_with_equipment(text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text);
drop function public.reserve_with_payment(text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text);
drop function public.get_finance_month(date);
drop function public.resolve_schedule_blocks(jsonb,date);
drop function public.quote_schedule_total(jsonb,date,integer,integer);
drop function public.reserve_scheduled_booking_internal(text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text);
drop function public.reserve_scheduled_booking(text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text);
drop function public.reserve_equipment_booking(text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,integer);
drop function public.reserve_staff_equipment_booking(text,date,text,text,integer,integer,integer,integer,boolean,boolean,text,text,text,integer);
drop function public.pos_reservations(date);
drop function public.get_court_finance_month(date);
drop function private.paddle_stack_time(date,integer);
drop function private.open_play_member_discount(uuid,date,integer,numeric);
drop function private.book_member_walk_in(uuid,uuid,date,text,text,integer,integer,integer,text,integer,integer,text,text,text,boolean,bigint,bigint,text);
drop function public.pos_payment_reviews();
drop function public.pos_book_walk_in(uuid,text,date,text,text,integer,integer,integer,integer,integer,text,text,text,boolean,integer);
drop function public.pos_calendar_reservations(date);
drop function public.pos_book_member_open_play_walk_in(uuid,uuid,date,text,text,integer,integer,integer,text,text,text,boolean,bigint,bigint,text);
drop function private.private_booking_member_discount(uuid,venue_settings,date,integer,integer,numeric);
drop function public.get_private_booking_member_discount(date,integer,integer);
drop function if exists public.open_play_attendance();
drop function private.court_quote(jsonb,date,integer,integer,integer);
drop function public.pos_book_member_walk_in(uuid,uuid,date,text,text,integer,integer,integer,integer,text,text,text,boolean,bigint,bigint,text);
drop function public.pos_quote_member_walk_in(uuid,date,integer,integer,integer);
drop function private.quote_member_open_play(uuid,date,integer,integer,integer);
drop function public.get_open_play_member_discount(date,integer);
drop function public.pos_quote_member_open_play_walk_in(uuid,date,integer,integer,integer);
drop function private.reserve_scheduled_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text);
drop function private.reserve_equipment_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,integer);
drop function public.pos_book_account_walk_in(uuid,uuid,text,date,integer,integer,integer,integer,integer,text,text,text,boolean,bigint,bigint,text);
drop function private.court_schedule(jsonb,date);
drop function private.session_courts(jsonb,date,integer,integer);
drop function private.paddle_stack_my_final_sessions();
drop function public.get_open_play_sessions(date);
drop function public.get_private_booking_member_discount(date,integer,integer,integer);
drop function public.pos_quote_member_walk_in(uuid,date,integer,integer,integer,integer);
drop function public.paddle_stack_open(integer,integer);

CREATE OR REPLACE FUNCTION public.resolve_schedule_blocks(p_venue jsonb, p_date date)
 RETURNS TABLE(block_id text, start_hour numeric, end_hour numeric, kind text, rate numeric, capacity integer)
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare cfg jsonb := p_venue->'schedule_config'; period jsonb; rows jsonb; day int := extract(isodow from p_date); h numeric; legacy_open boolean;
begin
  if cfg is null or cfg='null'::jsonb then
    if (p_venue->>'opening_hour') is null or (p_venue->>'closing_hour') is null or (p_venue->>'hourly_rate') is null then return; end if;
    legacy_open := coalesce((p_venue->>'open_play_enabled')::boolean,false) and day in (6,7);
    for h in select generate_series((p_venue->>'opening_hour')::numeric,(p_venue->>'closing_hour')::numeric-0.5,0.5) loop
      if legacy_open and h >= (p_venue->>'weekend_court_end_hour')::numeric and h < (p_venue->>'open_play_end_hour')::numeric then continue; end if;
      block_id := 'legacy-'||day||'-'||replace(h::text,'.','_'); start_hour:=h; end_hour:=h+0.5; kind:='court';
      rate:=case when h<(p_venue->>'evening_start_hour')::numeric then (p_venue->>'hourly_rate')::numeric else (p_venue->>'evening_hourly_rate')::numeric end;
      capacity:=coalesce((p_venue->>'private_court_capacity')::int,8); return next;
    end loop;
    if legacy_open then
      block_id:='legacy-open-'||day; start_hour:=(p_venue->>'open_play_start_hour')::numeric; end_hour:=(p_venue->>'open_play_end_hour')::numeric;
      kind:='open_play'; rate:=(p_venue->>'open_play_price')::numeric; capacity:=(p_venue->>'open_play_capacity')::int; return next;
    end if;
    return;
  end if;
  select value into period from jsonb_array_elements(cfg->'overrides')
    where p_date between (value->>'start_date')::date and (value->>'end_date')::date limit 1;
  rows:=case when period is null then cfg->'weekly' else period->'blocks' end;
  return query select b->>'id',(b->>'start')::numeric,(b->>'end')::numeric,b->>'kind',(b->>'rate')::numeric,(b->>'capacity')::int
    from jsonb_array_elements(rows) b where (b->'days') @> to_jsonb(array[day]) order by (b->>'start')::numeric;
end;
$function$;
revoke all on function public.resolve_schedule_blocks(jsonb,date) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.court_schedule(p_venue jsonb, p_date date)
 RETURNS TABLE(block_id text, start_hour numeric, end_hour numeric, kind text, rate numeric, capacity integer, court_ids integer[])
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  with blocks as (
    select b->>'id' as id, array(select value::int from jsonb_array_elements_text(b->'court_ids')) as ids
    from jsonb_array_elements(coalesce(
      (select period->'blocks' from jsonb_array_elements(p_venue->'schedule_config'->'overrides') period
       where p_date between (period->>'start_date')::date and (period->>'end_date')::date limit 1),
      p_venue->'schedule_config'->'weekly'
    )) b where b ? 'court_ids'
  )
  select s.*, blocks.ids from public.resolve_schedule_blocks(p_venue,p_date) s
    left join blocks on blocks.id = s.block_id
$function$;
revoke all on function private.court_schedule(jsonb,date) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.paddle_stack_time(p_date date, p_hour numeric)
 RETURNS timestamp with time zone
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select (p_date + p_hour*interval '1 hour') at time zone 'Asia/Manila';
$function$;
revoke all on function private.paddle_stack_time(date,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.session_courts(p_venue jsonb, p_date date, p_start numeric, p_end numeric)
 RETURNS integer[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select array(select c.id::int from public.courts c where c.active
    and (b.court_ids is null or c.id = any(b.court_ids)) order by c.id)
  from private.court_schedule(p_venue,p_date) b
  where b.kind='open_play' and (b.start_hour,b.end_hour)=(p_start,p_end)
$function$;
revoke all on function private.session_courts(jsonb,date,numeric,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.court_quote(p_venue jsonb, p_date date, p_start numeric, p_duration numeric, p_court integer)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  -- Price only the covered part of each rate block, rounding once at checkout.
  select case when p_start between 0 and 23.5 and p_duration between 1 and 7
      and mod(p_start,0.5)=0 and mod(p_duration,0.5)=0 and sum(span)=p_duration
    then round(sum(span*b.rate),2) end
  from private.court_schedule(p_venue,p_date) b
  cross join lateral (select least(b.end_hour,p_start+p_duration)-greatest(b.start_hour,p_start) as span) part
  where b.kind='court' and span>0 and (b.court_ids is null or p_court=any(b.court_ids));
$function$;
revoke all on function private.court_quote(jsonb,date,numeric,numeric,integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.quote_schedule_total(p_venue jsonb, p_date date, p_start numeric, p_duration numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  -- Price only the covered part of each rate block, rounding once at checkout.
  select case when p_start between 0 and 23.5 and p_duration between 1 and 7
      and mod(p_start,0.5)=0 and mod(p_duration,0.5)=0 and sum(span)=p_duration
    then round(sum(span*b.rate),2) end
  from public.resolve_schedule_blocks(p_venue,p_date) b
  cross join lateral (select least(b.end_hour,p_start+p_duration)-greatest(b.start_hour,p_start) as span) part
  where b.kind='court' and span>0;
$function$;
revoke all on function public.quote_schedule_total(jsonb,date,numeric,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_availability(p_date date)
 RETURNS TABLE(court_id smallint, start_hour numeric, duration numeric, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30 then
    raise exception 'Booking: Choose a date within the next 30 days.';
  end if;
  perform public.expire_unpaid_holds();
  return query select b.court_id, b.start_hour, b.duration, b.status from public.bookings b
    where b.booking_date = p_date and b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked');
end;
$function$;
revoke all on function public.get_availability(date) from public, anon, authenticated;
grant execute on function public.get_availability(date) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_booking(p_court integer, p_date date, p_start numeric, p_duration numeric, p_name text, p_phone text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; booking_id uuid; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Booking: Please sign in to reserve a court.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id = true for share;
  if not v.booking_enabled then raise exception 'Booking: Reservations are not open yet.'; end if;
  if p_court is null or not exists (select 1 from public.courts c where c.id=p_court and c.active) or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0 or p_start is null or p_start < v.opening_hour or p_start + p_duration > v.closing_hour then
    raise exception 'Booking: Choose a valid court and a time within opening hours.';
  end if;
  if p_date is null or p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30 or (p_date + (p_start)*interval '1 hour') at time zone 'Asia/Manila' <= now() then
    raise exception 'Booking: Choose a future time within the next 30 days.';
  end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 or p_phone is null or p_phone !~ '^(\+63|0)9[0-9]{9}$' then raise exception 'Booking: Enter your name and a valid Philippine mobile number.'; end if;
  if (select count(*) from public.bookings where user_id = uid and status in ('awaiting_payment','awaiting_verification')) >= 2 then
    raise exception 'Booking: You already have two pending reservations. Complete or cancel one first.';
  end if;
  insert into public.bookings (user_id,court_id,booking_date,start_hour,duration,total_amount,hold_expires_at,customer_name,customer_phone)
    values (uid,p_court,p_date,p_start,p_duration,public.quote_court_total(p_start,p_duration),now() + make_interval(mins => v.hold_minutes),trim(p_name),p_phone)
    returning id into booking_id;
  return booking_id;
end;
$function$;
revoke all on function public.create_booking(integer,date,numeric,numeric,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.quote_court_total(p_start numeric, p_duration numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; total numeric;
begin
  select * into v from public.venue_settings where id = true;
  if v.hourly_rate is null or v.opening_hour is null or v.closing_hour is null
    or p_start is null or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0
    or mod(p_start,0.5)<>0 or p_start < v.opening_hour or p_start + p_duration > v.closing_hour then
    raise exception 'Booking: Choose a valid time within opening hours.';
  end if;
  total := greatest(0, least(p_start+p_duration,v.evening_start_hour)-p_start)*v.hourly_rate
    + greatest(0,p_start+p_duration-greatest(p_start,v.evening_start_hour))*v.evening_hourly_rate;
  return round(total,2);
end;
$function$;
revoke all on function public.quote_court_total(numeric,numeric) from public, anon, authenticated;
grant execute on function public.quote_court_total(numeric,numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.protect_open_play_settings()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if row(new.open_play_enabled,new.open_play_start_hour,new.open_play_end_hour,new.weekend_court_end_hour,new.opening_hour,new.closing_hour)
    is distinct from row(old.open_play_enabled,old.open_play_start_hour,old.open_play_end_hour,old.weekend_court_end_hour,old.opening_hour,old.closing_hour)
    and exists(select 1 from public.bookings b where b.booking_type = 'open_play'
      and (b.booking_date + (b.start_hour + b.duration)*interval '1 hour') at time zone 'Asia/Manila' > now()
      and b.status in ('awaiting_payment','awaiting_verification','confirmed')
      and (b.status <> 'awaiting_payment' or b.hold_expires_at > now()))
  then raise exception 'Booking: Existing open-play passes use this schedule. Cancel those passes before changing session hours.'; end if;
  if new.open_play_capacity is not null and exists(
    select 1 from public.bookings b where b.booking_type = 'open_play'
      and b.booking_date >= (now() at time zone 'Asia/Manila')::date
      and b.status in ('awaiting_payment','awaiting_verification','confirmed')
      and (b.status <> 'awaiting_payment' or b.hold_expires_at > now())
    group by b.booking_date having sum(b.participant_count) > new.open_play_capacity)
  then raise exception 'Booking: The new player limit is lower than the passes already reserved for a session.'; end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_create_booking(p_court integer, p_date date, p_start numeric, p_duration numeric, p_name text, p_phone text, p_blocked boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; booking_id uuid;
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id = true for share;
  if p_court is null or not exists (select 1 from public.courts c where c.id=p_court and c.active) or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0 or p_start is null or p_start < coalesce(v.opening_hour,0) or p_start + p_duration > coalesce(v.closing_hour,24) then raise exception 'Booking: Choose a valid time within opening hours.'; end if;
  if p_date is null or p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30 or (p_date + (p_start)*interval '1 hour') at time zone 'Asia/Manila' <= now() then raise exception 'Booking: Choose a future time within the next 30 days.'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 then raise exception 'Booking: Enter a customer name or block reason.'; end if;
  if not p_blocked and (v.hourly_rate is null or p_phone is null or p_phone !~ '^(\+63|0)9[0-9]{9}$') then raise exception 'Booking: Set your hourly rate and enter a valid customer mobile number.'; end if;
  insert into public.bookings (court_id,booking_date,start_hour,duration,total_amount,status,customer_name,customer_phone)
  values (p_court,p_date,p_start,p_duration,case when p_blocked then 0 else public.quote_court_total(p_start,p_duration) end,case when p_blocked then 'blocked' else 'confirmed' end,trim(p_name),coalesce(p_phone,'')) returning id into booking_id;
  return booking_id;
end;
$function$;
revoke all on function public.staff_create_booking(integer,date,numeric,numeric,text,text,boolean) from public, anon, authenticated;
grant execute on function public.staff_create_booking(integer,date,numeric,numeric,text,text,boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.get_open_play_availability(p_date date)
 RETURNS TABLE(enabled boolean, start_hour numeric, end_hour numeric, price numeric, capacity integer, players integer, remaining integer, conflict boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; occupied int;
begin
  if p_date is null or p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30
    then raise exception 'Booking: Choose a date within the next 30 days.'; end if;
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id = true;
  select coalesce(sum(b.participant_count),0)::int into occupied from public.bookings b
    where b.booking_date = p_date and b.booking_type = 'open_play'
    and b.status in ('awaiting_payment','awaiting_verification','confirmed');
  return query select v.open_play_enabled and extract(isodow from p_date) in (6,7),
    v.open_play_start_hour,v.open_play_end_hour,v.open_play_price,v.open_play_capacity,occupied,
    case when v.open_play_capacity is null then null::int else greatest(0,v.open_play_capacity-occupied) end,
    exists(select 1 from public.bookings b where b.booking_date = p_date and b.booking_type = 'court'
      and b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked')
      and b.start_hour < v.open_play_end_hour and b.start_hour + b.duration > v.open_play_start_hour);
end;
$function$;
revoke all on function public.get_open_play_availability(date) from public, anon, authenticated;
grant execute on function public.get_open_play_availability(date) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.staff_record_booking(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare booking_id uuid;
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  if p_kind is null or p_kind not in ('court','open_play') or p_blocked is null
    or (p_kind='open_play' and p_blocked) then raise exception 'Booking: Choose a valid reservation type.'; end if;
  if p_kind='open_play' then
    booking_id := public.create_open_play_booking(p_date,p_people,p_name,p_phone,true);
  else
    booking_id := public.staff_create_booking(p_court,p_date,p_start,p_duration,p_name,p_phone,p_blocked);
  end if;
  if not p_blocked then perform public.staff_save_booking_finance(booking_id,p_method,p_notes); end if;
  return booking_id;
end;
$function$;
revoke all on function public.staff_record_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,text,text) from public, anon, authenticated;
grant execute on function public.staff_record_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,text,text) to authenticated;

CREATE OR REPLACE FUNCTION public.reserve_with_equipment(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare booking_id uuid; equipment_price numeric;
begin
  if auth.uid() is null then raise exception 'Booking: Please sign in before reserving.'; end if;
  if p_kind is null or p_kind not in ('court','open_play') or p_rental is null or p_walk_in is null or p_blocked is null
    or (p_blocked and (not p_walk_in or p_kind<>'court' or p_rental))
    then raise exception 'Booking: Choose a valid reservation and equipment option.'; end if;
  if p_walk_in then
    if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
    booking_id := public.staff_record_booking(p_kind,p_date,p_name,p_phone,p_court,p_start,p_duration,p_people,p_blocked,p_method,p_notes);
  elsif p_kind='open_play' then
    booking_id := public.create_open_play_booking(p_date,p_people,p_name,p_phone,false);
  else
    booking_id := public.create_booking(p_court,p_date,p_start,p_duration,p_name,p_phone);
  end if;
  if p_rental then
    -- The booking function already holds a shared venue lock; rates cannot
    -- change between its base quote and this equipment charge.
    select equipment_rental_price into equipment_price from public.venue_settings where id=true for share;
    update public.bookings set equipment_rental=true,equipment_amount=equipment_price,
      total_amount=total_amount+equipment_price where id=booking_id;
  end if;
  return booking_id;
end;
$function$;
revoke all on function public.reserve_with_equipment(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reserve_with_payment(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare booking_id uuid;
begin
  if p_payment_option is null or p_payment_option not in ('full','reservation_fee')
    or (p_blocked and p_payment_option<>'full') then raise exception 'Booking: Choose reservation fee or full payment.'; end if;
  booking_id := public.reserve_with_equipment(p_kind,p_date,p_name,p_phone,p_court,p_start,p_duration,p_people,p_rental,p_walk_in,p_blocked,p_method,p_notes);
  update public.bookings set payment_option=p_payment_option where id=booking_id;
  return booking_id;
end;
$function$;
revoke all on function public.reserve_with_payment(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validate_schedule_blocks(p_blocks jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare b jsonb; d jsonb;
begin
  if jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks)>100 then
    raise exception 'Booking: Supply at most 100 time blocks.'; end if;
  for b in select value from jsonb_array_elements(p_blocks) loop
    if jsonb_typeof(b) is distinct from 'object' or coalesce(b->>'id','') !~ '^[a-zA-Z0-9_-]{1,64}$'
      or coalesce(b->>'kind','') not in ('court','open_play')
      or jsonb_typeof(b->'days') is distinct from 'array'
      or jsonb_typeof(b->'start') is distinct from 'number' or jsonb_typeof(b->'end') is distinct from 'number'
      or jsonb_typeof(b->'rate') is distinct from 'number'
      then raise exception 'Booking: Check the days, times, type, and rate for each block.'; end if;
    if mod((b->>'start')::numeric,0.5)<>0 or mod((b->>'end')::numeric,0.5)<>0
      or (b->>'start')::numeric not between 0 and 23.5 or (b->>'end')::numeric not between 0.5 and 24
      or (b->>'end')::numeric <= (b->>'start')::numeric or (b->>'rate')::numeric not between 0.01 and 100000
      or round((b->>'rate')::numeric,2)<>(b->>'rate')::numeric
      then raise exception 'Booking: Use times in 30-minute increments and a positive rate with at most two decimals.'; end if;
    if b ? 'court_ids' then
      if jsonb_typeof(b->'court_ids') is distinct from 'array' or jsonb_array_length(b->'court_ids')=0 then
        raise exception 'Booking: Select at least one court for each block.'; end if;
      if (select count(distinct c.id) from jsonb_array_elements(b->'court_ids') item
          join public.courts c on item=to_jsonb(c.id) and c.active) <> jsonb_array_length(b->'court_ids') then
        raise exception 'Booking: Choose each active court only once per block.'; end if;
    end if;
    if jsonb_array_length(b->'days') not between 1 and 7 then raise exception 'Booking: Choose at least one day.'; end if;
    for d in select value from jsonb_array_elements(b->'days') loop
      if jsonb_typeof(d) is distinct from 'number' or d::text !~ '^[1-7]$' then raise exception 'Booking: Choose valid weekdays.'; end if;
    end loop;
    if (select count(distinct value) from jsonb_array_elements_text(b->'days'))<>jsonb_array_length(b->'days') then
      raise exception 'Booking: Choose each weekday once.'; end if;
    if not (b ? 'capacity') or (b->'capacity'<>'null'::jsonb and
      (jsonb_typeof(b->'capacity') is distinct from 'number' or b->>'capacity' !~ '^\d+$')) then
      raise exception 'Booking: Enter a whole-number player limit.'; end if;
    if b->'capacity'<>'null'::jsonb and (b->>'capacity')::int not between 1 and 100000 then
      raise exception 'Booking: The player limit must be positive.'; end if;
    if b->>'kind'='court' and ((b->>'capacity') is null or (b->>'capacity')::int>100) then
      raise exception 'Booking: Private courts need a player limit between 1 and 100.'; end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_blocks))<>jsonb_array_length(p_blocks) then
    raise exception 'Booking: Time-block identifiers must be unique.'; end if;
  if exists(select 1 from jsonb_array_elements(p_blocks) with ordinality a(b,i)
    join jsonb_array_elements(p_blocks) with ordinality c(b,i) on c.i>a.i
    where (a.b->>'start')::numeric<(c.b->>'end')::numeric and (a.b->>'end')::numeric>(c.b->>'start')::numeric
      and ((a.b->>'kind'='open_play' and c.b->>'kind'='open_play')
        or not (a.b ? 'court_ids') or not (c.b ? 'court_ids')
        or exists(select 1 from jsonb_array_elements(a.b->'court_ids') x where c.b->'court_ids' @> jsonb_build_array(x)))
      and exists(select 1 from jsonb_array_elements_text(a.b->'days') ad
        join jsonb_array_elements_text(c.b->'days') cd on ad.value=cd.value)) then
    raise exception 'Booking: Time blocks overlap on the same day.'; end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_finance_month(p_month date)
 RETURNS TABLE(report_date date, court_1_sales numeric, court_2_sales numeric, open_play_sales numeric, total_sales numeric, court_1_hours numeric, court_2_hours numeric, open_play_players bigint, cash_sales numeric, gcash_sales numeric, bank_transfer_sales numeric, card_sales numeric, other_sales numeric, unspecified_sales numeric, pending_value numeric, confirmed_bookings bigint, equipment_sales numeric, booking_value numeric, balance_due numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  if p_month is null or p_month not between date '2000-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'Booking: Choose a valid report month.'; end if;
  perform public.expire_unpaid_holds();
  return query
  with receipts as (
    select b.*,coalesce(f.payment_method,case when b.user_id is not null then 'gcash' else 'unspecified' end) as method,
      case when b.total_amount>0 then round(b.equipment_amount*b.paid_amount/b.total_amount,2) else 0 end as equipment_collected,
      case when b.balance_paid_at is not null then b.initial_payment_amount else b.paid_amount end as initial_collected,
      case when b.balance_paid_at is not null then b.total_amount-b.initial_payment_amount else 0 end as balance_collected
    from public.bookings b left join public.booking_finance f on f.booking_id=b.id
    where b.booking_date>=p_month and b.booking_date<p_month+interval '1 month'
      and b.status in ('confirmed','awaiting_payment','awaiting_verification')
  )
  select d::date,
    coalesce(sum(s.paid_amount-s.equipment_collected) filter(where s.status='confirmed' and s.court_id=1),0),
    coalesce(sum(s.paid_amount-s.equipment_collected) filter(where s.status='confirmed' and s.court_id=2),0),
    coalesce(sum(s.paid_amount-s.equipment_collected) filter(where s.status='confirmed' and s.booking_type='open_play'),0),
    coalesce(sum(s.paid_amount) filter(where s.status='confirmed'),0),
    coalesce(sum(s.duration) filter(where s.status='confirmed' and s.court_id=1),0),
    coalesce(sum(s.duration) filter(where s.status='confirmed' and s.court_id=2),0),
    coalesce(sum(s.participant_count) filter(where s.status='confirmed' and s.booking_type='open_play'),0),
    coalesce(sum((case when s.method='cash' then s.initial_collected else 0 end)+(case when s.balance_payment_method='cash' then s.balance_collected else 0 end)) filter(where s.status='confirmed'),0),
    coalesce(sum((case when s.method='gcash' then s.initial_collected else 0 end)+(case when s.balance_payment_method='gcash' then s.balance_collected else 0 end)) filter(where s.status='confirmed'),0),
    coalesce(sum((case when s.method='bank_transfer' then s.initial_collected else 0 end)+(case when s.balance_payment_method='bank_transfer' then s.balance_collected else 0 end)) filter(where s.status='confirmed'),0),
    coalesce(sum((case when s.method='card' then s.initial_collected else 0 end)+(case when s.balance_payment_method='card' then s.balance_collected else 0 end)) filter(where s.status='confirmed'),0),
    coalesce(sum((case when s.method='other' then s.initial_collected else 0 end)+(case when s.balance_payment_method='other' then s.balance_collected else 0 end)) filter(where s.status='confirmed'),0),
    coalesce(sum(s.initial_collected) filter(where s.status='confirmed' and s.method='unspecified'),0),
    coalesce(sum(s.total_amount) filter(where s.status in ('awaiting_payment','awaiting_verification')),0),
    count(s.id) filter(where s.status='confirmed'),
    coalesce(sum(s.equipment_collected) filter(where s.status='confirmed'),0),
    coalesce(sum(s.total_amount) filter(where s.status='confirmed'),0),
    coalesce(sum(s.total_amount-s.paid_amount) filter(where s.status='confirmed'),0)
  from generate_series(p_month::timestamp,p_month+interval '1 month'-interval '1 day',interval '1 day') d
  left join receipts s on s.booking_date=d::date
  group by d order by d;
end;
$function$;
revoke all on function public.get_finance_month(date) from public, anon, authenticated;
grant execute on function public.get_finance_month(date) to authenticated;

CREATE OR REPLACE FUNCTION public.create_open_play_booking(p_date date, p_people integer, p_name text, p_phone text, p_walk_in boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; booking_id uuid; uid uuid := auth.uid(); session_end timestamptz;
begin
  if uid is null then raise exception 'Booking: Please sign in to reserve open-play passes.'; end if;
  if p_walk_in is null then raise exception 'Booking: Choose a valid reservation type.'; end if;
  if p_walk_in and not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id = true for share;
  if not p_walk_in and not v.booking_enabled then raise exception 'Booking: Reservations are not open yet.'; end if;
  if p_date is null or p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30
    then raise exception 'Booking: Choose a date within the next 30 days.'; end if;
  session_end := (p_date + (v.open_play_end_hour)*interval '1 hour') at time zone 'Asia/Manila';
  if session_end <= now() then raise exception 'Booking: This open-play session has ended.'; end if;
  if p_people is null or p_people not between 1 and 20 then raise exception 'Booking: Choose between 1 and 20 players per reservation.'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 or p_phone is null or p_phone !~ '^(\+63|0)9[0-9]{9}$'
    then raise exception 'Booking: Enter your name and a valid Philippine mobile number.'; end if;
  if not p_walk_in and (select count(*) from public.bookings where user_id = uid and status in ('awaiting_payment','awaiting_verification')) >= 2
    then raise exception 'Booking: You already have two pending reservations. Complete or cancel one first.'; end if;
  insert into public.bookings(user_id,court_id,booking_type,participant_count,booking_date,start_hour,duration,total_amount,status,hold_expires_at,customer_name,customer_phone)
  values(case when p_walk_in then null else uid end,null,'open_play',p_people,p_date,v.open_play_start_hour,v.open_play_end_hour-v.open_play_start_hour,
    v.open_play_price*p_people,case when p_walk_in then 'confirmed' else 'awaiting_payment' end,
    case when p_walk_in then null else least(now()+make_interval(mins=>v.hold_minutes),session_end) end,trim(p_name),p_phone)
  returning id into booking_id;
  return booking_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.reserve_scheduled_booking(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  return public.reserve_scheduled_booking_internal(p_kind,p_date,p_name,p_phone,p_court,p_start,p_duration,p_people,
    p_rental,p_walk_in,p_blocked,p_method,p_notes,p_payment_option);
end;
$function$;
revoke all on function public.reserve_scheduled_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text) from public, anon, authenticated;
grant execute on function public.reserve_scheduled_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text) to authenticated;

CREATE OR REPLACE FUNCTION public.request_customer_booking(p_action text, p_input jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid:=auth.uid(); bucket text; request_at timestamptz; recent timestamptz[];
  retry_seconds int; booking_id uuid; error_message text; error_code text;
begin
  if uid is null then return jsonb_build_object('error','Please sign in before continuing.','code','AUTH_REQUIRED'); end if;
  bucket:=case p_action when 'reserve_court' then 'reserve' when 'reserve_open_play' then 'reserve'
    when 'cancel' then 'cancel' when 'payment' then 'payment' end;
  if bucket is null then return jsonb_build_object('error','Choose a valid booking action.','code','INVALID_INPUT'); end if;

  insert into private.booking_request_limits(user_id,action) values(uid,bucket) on conflict do nothing;
  -- Serialize the check and append. Separate browser tabs/servers cannot spend
  -- the same allowance concurrently. At most three rows/five times per account.
  select attempts into recent from private.booking_request_limits where user_id=uid and action=bucket for update;
  request_at:=clock_timestamp();
  select coalesce(array_agg(attempt order by attempt),'{}'::timestamptz[]) into recent
    from unnest(recent) attempt where attempt>request_at-interval '10 minutes';
  if cardinality(recent)>=5 then
    retry_seconds:=greatest(1,ceil(extract(epoch from recent[1]+interval '10 minutes'-request_at))::int);
    return jsonb_build_object('error','Too many requests. Please try again in '||ceil(retry_seconds/60.0)::int||
      case when retry_seconds<=60 then ' minute.' else ' minutes.' end,
      'code','RATE_LIMITED','retry_after_seconds',retry_seconds);
  end if;
  update private.booking_request_limits set attempts=array_append(recent,request_at) where user_id=uid and action=bucket;

  -- Only business writes roll back on failure. The counter above stays outside
  -- this exception subtransaction, so malformed/conflicting requests count too.
  begin
    if p_input is null or jsonb_typeof(p_input)<>'object' then
      return jsonb_build_object('error','Check the booking details and try again.','code','INVALID_INPUT');
    end if;
    if bucket='reserve' then
      -- Identity, price, status, staff flags and finance fields never come from
      -- the caller. Courts and open play deliberately share one allowance.
      booking_id:=public.reserve_equipment_booking(
        p_kind=>case when p_action='reserve_court' then 'court' else 'open_play' end,
        p_date=>(p_input->>'booking_date')::date,
        p_name=>p_input->>'customer_name',p_phone=>trim(p_input->>'customer_phone'),
        p_court=>(p_input->>'court_id')::int,p_start=>(p_input->>'start_hour')::numeric,
        p_duration=>coalesce((p_input->>'duration')::numeric,1),p_people=>coalesce((p_input->>'participant_count')::int,1),
        p_rental=>coalesce((p_input->>'equipment_rental')::boolean,false),
        p_walk_in=>false,p_blocked=>false,p_payment_option=>coalesce(p_input->>'payment_option','full'),
        p_quantity=>(p_input->>'equipment_quantity')::int);
      if p_input->>'expected_total_cents' is not null
        and (p_input->>'expected_total_cents')::bigint is distinct from
          (select (total_amount * 100)::bigint from public.bookings where id = booking_id)
      then
        raise exception 'Booking: Your booking price changed. Review the updated total and try again.';
      end if;
      return jsonb_build_object('id',booking_id);
    elsif bucket='payment' then
      perform public.submit_payment_reference((p_input->>'booking_id')::uuid,trim(p_input->>'reference'));
    else
      perform public.cancel_booking((p_input->>'booking_id')::uuid);
    end if;
    return jsonb_build_object('success',true);
  exception when others then
    get stacked diagnostics error_message=message_text,error_code=returned_sqlstate;
    if error_code='23P01' then error_message:='That time was just reserved. Please choose another slot.';
    elsif left(error_message,9)='Booking: ' then error_message:=substr(error_message,10);
    elsif error_code like '22%' then error_message:='Check the booking details and try again.';
    else error_message:='We couldn’t complete that request. Please refresh and try again.';
    end if;
    return jsonb_build_object('error',error_message,'code','REQUEST_REJECTED');
  end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.reserve_staff_equipment_booking(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text, p_quantity integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  return public.reserve_equipment_booking(p_kind,p_date,p_name,p_phone,p_court,p_start,p_duration,p_people,
    p_rental,true,p_blocked,p_method,p_notes,p_payment_option,p_quantity);
end;
$function$;
revoke all on function public.reserve_staff_equipment_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.reserve_staff_equipment_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,text,text,text,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_reservations(p_date date)
 RETURNS TABLE(id uuid, reference text, customer_name text, booking_date date, start_hour numeric, duration numeric, court_id smallint, booking_type text, status text, total_amount numeric, paid_amount numeric, initial_payment_amount numeric, payment_reference text, payment_option text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform private.pos_require_staff();
 if p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then
  raise exception 'POS: Choose a valid reservation date.';
 end if;
 perform public.expire_unpaid_holds();
 return query
  select b.id,b.reference,b.customer_name,b.booking_date,b.start_hour,b.duration,
   b.court_id,b.booking_type,b.status,b.total_amount,b.paid_amount,
   b.initial_payment_amount,b.payment_reference,b.payment_option
  from public.bookings b where b.booking_date between p_date and p_date+30
  order by b.booking_date,b.start_hour,b.id;
end;$function$;
revoke all on function public.pos_reservations(date) from public, anon, authenticated;
grant execute on function public.pos_reservations(date) to authenticated;

CREATE OR REPLACE FUNCTION public.get_court_finance_month(p_month date)
 RETURNS TABLE(report_date date, court_id smallint, sales numeric, hours numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_staff() then raise exception 'Booking: Staff access is required.'; end if;
  if p_month is null or p_month not between date '2000-01-01' and date '2100-12-01' or extract(day from p_month)<>1 then
    raise exception 'Booking: Choose a valid report month.'; end if;
  perform public.expire_unpaid_holds();
  return query
    select d::date,c.id,
      coalesce(sum(b.paid_amount-case when b.total_amount>0 then round(b.equipment_amount*b.paid_amount/b.total_amount,2) else 0 end),0),
      coalesce(sum(b.duration),0)
    from generate_series(p_month::timestamp,p_month+interval '1 month'-interval '1 day',interval '1 day') d
    cross join public.courts c
    left join public.bookings b on b.booking_date=d::date and b.court_id=c.id and b.booking_type='court' and b.status='confirmed'
    group by d,c.id order by d,c.id;
end;
$function$;
revoke all on function public.get_court_finance_month(date) from public, anon, authenticated;
grant execute on function public.get_court_finance_month(date) to authenticated;

CREATE OR REPLACE FUNCTION private.book_member_walk_in(p_key uuid, p_customer uuid, p_date date, p_name text, p_phone text, p_court integer, p_start numeric, p_duration numeric, p_kind text, p_people integer, p_quantity integer, p_payment_option text, p_method text, p_reference text, p_verified boolean, p_collected_cents bigint, p_expected_total_cents bigint, p_notes text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  existing private.pos_walk_in_requests%rowtype;
  booking public.bookings%rowtype;
  venue public.venue_settings%rowtype;
  booking_id uuid;
  gcash_reference text := nullif(btrim(p_reference), '');
  discount numeric;
  fingerprint bytea;
  request_fields jsonb; use_account_contact boolean := p_name is null and p_phone is null;
begin
  perform private.pos_require_staff();
  if p_key is null or p_verified is distinct from true or p_collected_cents is null or p_collected_cents < 0
    or p_expected_total_cents is null or p_expected_total_cents < 0 or p_method is null
    or (p_method not in ('cash', 'gcash') and (not public.is_staff() or p_method not in ('card', 'bank_transfer', 'other')))
    or p_notes is null or length(p_notes) > 2000 or (not public.is_staff() and btrim(p_notes) <> '') then
    raise exception 'POS: Check the booking total and confirm the received payment.';
  end if;
  if (p_method = 'gcash') is distinct from (gcash_reference is not null) then
    raise exception 'POS: Enter a verified transaction reference for GCash payments only.';
  end if;
  if p_quantity is null or p_quantity not between 0 and 100 then
    raise exception 'Booking: Choose a valid number of equipment sets.';
  end if;
  request_fields := jsonb_build_array('member', p_customer, p_date, btrim(p_name), p_phone, p_court, p_start,
    p_duration, p_quantity, p_payment_option, p_method, gcash_reference, p_collected_cents, p_expected_total_cents, btrim(p_notes));
  -- Keep existing court retries compatible with migration 045.
  if p_kind = 'open_play' then request_fields := request_fields || jsonb_build_array(p_kind, p_people); end if;
  fingerprint := sha256(convert_to(request_fields::text, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('ascent-walk-in:' || p_key::text, 0));
  select * into existing from private.pos_walk_in_requests where id = p_key;
  if found then
    if existing.actor_id <> auth.uid() or existing.request_hash <> fingerprint then
      raise exception 'POS: This request already recorded a different booking. Check Reservations before retrying.';
    end if;
    return existing.booking_id;
  end if;

  perform private.require_confirmed_walk_in_customer(p_customer);

  if use_account_contact then
    select case when length(profile.full_name) >= 2 then profile.full_name else
      case when length(profile.email_name) >= 2 then profile.email_name else 'Account holder' end end,
      case when u.phone_confirmed_at is not null then
        case when u.phone ~ '^(\+63|0)9[0-9]{9}$' then u.phone
          when u.phone ~ '^639[0-9]{9}$' then '+' || u.phone end
      end
    into p_name, p_phone
    from auth.users u
    cross join lateral (
      select private.walk_in_account_name(u.raw_user_meta_data) as full_name,
        left(split_part(btrim(u.email), '@', 1), 100) as email_name
    ) profile
    where u.id = p_customer;
  end if;
  booking_id := private.reserve_equipment_booking(use_account_contact, p_kind, p_date, p_name, p_phone, p_court, p_start,
    p_duration, p_people, p_quantity > 0, true, false, 'unspecified', '', p_payment_option, p_quantity);
  select * into booking from public.bookings where id = booking_id;
  if p_kind = 'open_play' then
    discount := private.open_play_member_discount(p_customer, booking.booking_date, booking.start_hour,
      (booking.total_amount - booking.equipment_amount) / booking.participant_count);
  else
    select * into venue from public.venue_settings where id;
    discount := private.private_booking_member_discount(p_customer, venue, booking.booking_date, booking.start_hour,
      booking.duration, booking.total_amount - booking.equipment_amount);
  end if;
  if round((booking.total_amount - discount) * 100) <> p_expected_total_cents then
    raise exception 'Booking: The price or membership changed. Go back and review the updated total.';
  end if;

  update public.bookings set user_id = p_customer, account_linked_walk_in = true,
    membership_discount_amount = discount, total_amount = total_amount - discount, payment_reference = gcash_reference
    where id = booking_id returning * into booking;
  if round(booking.paid_amount * 100) <> p_collected_cents then
    raise exception 'POS: The amount to collect changed. Go back and review the updated total.';
  end if;
  update public.booking_finance set payment_method = p_method, notes = btrim(p_notes), updated_at = now(), updated_by = auth.uid()
    where booking_finance.booking_id = booking.id;
  insert into private.pos_walk_in_requests(id, actor_id, booking_id, request_hash)
    values (p_key, auth.uid(), booking.id, fingerprint);
  insert into public.pos_audit(actor_id, action, entity_id, detail)
    values (auth.uid(), 'booking.walk_in', booking.id, jsonb_build_object('method', p_method, 'membership_discount', discount));
  return booking.id;
end;
$function$;
revoke all on function private.book_member_walk_in(uuid,uuid,date,text,text,integer,numeric,numeric,text,integer,integer,text,text,text,boolean,bigint,bigint,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pos_payment_reviews()
 RETURNS TABLE(id uuid, reference text, customer_name text, booking_date date, start_hour numeric, duration numeric, court_id smallint, booking_type text, status text, total_amount numeric, paid_amount numeric, initial_payment_amount numeric, payment_reference text, payment_option text, payment_submitted_at timestamp with time zone, overdue boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.pos_require_staff();
  -- For legacy submissions, the original hold deadline is the latest time a
  -- reference could have been accepted. Keep the exact submission time unknown.
  return query select
    b.id, b.reference, b.customer_name, b.booking_date, b.start_hour, b.duration,
    b.court_id, b.booking_type, b.status, b.total_amount, b.paid_amount,
    b.initial_payment_amount, b.payment_reference, b.payment_option, b.payment_submitted_at,
    coalesce(b.payment_submitted_at, b.hold_expires_at, b.created_at) <= now() - interval '30 minutes'
  from public.bookings b
  where b.status = 'awaiting_verification' and b.payment_reference is not null
  order by coalesce(b.payment_submitted_at, b.hold_expires_at, b.created_at), b.id;
end;
$function$;
revoke all on function public.pos_payment_reviews() from public, anon, authenticated;
grant execute on function public.pos_payment_reviews() to authenticated;

CREATE OR REPLACE FUNCTION public.pos_book_walk_in(p_key uuid, p_kind text, p_date date, p_name text, p_phone text, p_court integer, p_start numeric, p_duration numeric, p_people integer, p_quantity integer, p_payment_option text, p_method text, p_reference text, p_verified boolean, p_collected_cents integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  existing private.pos_walk_in_requests%rowtype;
  new_booking_id uuid;
  ref text := nullif(btrim(p_reference), '');
  fingerprint bytea;
begin
  perform private.pos_require_staff();
  if p_key is null or p_verified is distinct from true or p_collected_cents is null or p_collected_cents < 0
    or p_method is null or p_method not in ('cash', 'gcash') then
    raise exception 'POS: Choose cash or GCash and confirm the received payment.';
  end if;
  if p_quantity is null or p_quantity not between 0 and 100 then
    raise exception 'Booking: Choose a valid number of equipment sets.';
  end if;
  if p_method = 'gcash' and ref is null then
    raise exception 'POS: Enter the verified GCash transaction reference.';
  end if;
  if p_method = 'cash' and ref is not null then
    raise exception 'POS: Use a payment reference only for GCash.';
  end if;
  fingerprint := sha256(convert_to(jsonb_build_array(p_kind, p_date, btrim(p_name), p_phone, p_court,
    p_start, p_duration, p_people, p_quantity, p_payment_option, p_method, ref, p_collected_cents)::text, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended('ascent-walk-in:' || p_key::text, 0));
  select * into existing from private.pos_walk_in_requests where id = p_key;
  if found then
    if existing.actor_id <> auth.uid() or existing.request_hash <> fingerprint then
      raise exception 'POS: This request already recorded a different booking. Check Reservations before retrying.';
    end if;
    return existing.booking_id;
  end if;

  new_booking_id := public.reserve_equipment_booking(p_kind, p_date, p_name, p_phone, p_court,
    p_start, p_duration, p_people, p_quantity > 0, true, false, 'unspecified', '', p_payment_option, p_quantity);
  if not exists(select 1 from public.bookings where id = new_booking_id and paid_amount * 100 = p_collected_cents) then
    raise exception 'POS: The payment amount changed. Refresh the calendar and check the updated price.';
  end if;
  update public.booking_finance f
    set payment_method = p_method, updated_at = now(), updated_by = auth.uid()
    where f.booking_id = new_booking_id;
  if p_method = 'gcash' then
    -- The shared POS trigger validates the reference and rejects reuse across the ledger.
    update public.bookings set payment_reference = ref where id = new_booking_id;
  end if;
  insert into private.pos_walk_in_requests(id, actor_id, booking_id, request_hash)
    values (p_key, auth.uid(), new_booking_id, fingerprint);
  insert into public.pos_audit(actor_id, action, entity_id, detail)
    values (auth.uid(), 'booking.walk_in', new_booking_id, jsonb_build_object('method', p_method));
  return new_booking_id;
end;
$function$;
revoke all on function public.pos_book_walk_in(uuid,text,date,text,text,integer,numeric,numeric,integer,integer,text,text,text,boolean,integer) from public, anon, authenticated;
grant execute on function public.pos_book_walk_in(uuid,text,date,text,text,integer,numeric,numeric,integer,integer,text,text,text,boolean,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_calendar_reservations(p_date date)
 RETURNS TABLE(id uuid, reference text, customer_name text, start_hour numeric, duration numeric, court_id smallint, booking_type text, participant_count integer, status text, total_amount numeric, paid_amount numeric, initial_payment_amount numeric, payment_option text, payment_reference text, payment_rejected_at timestamp with time zone, equipment_rental boolean, equipment_quantity integer, equipment_amount numeric, equipment_ball_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.pos_require_staff();
  if p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then
    raise exception 'POS: Choose a valid calendar date.';
  end if;
  return query select b.id, b.reference, b.customer_name, b.start_hour, b.duration, b.court_id,
    b.booking_type, b.participant_count::int, b.status, b.total_amount, b.paid_amount,
    b.initial_payment_amount, b.payment_option, b.payment_reference, b.payment_rejected_at,
    b.equipment_rental, b.equipment_quantity, b.equipment_amount, b.equipment_ball_count::int
  from public.bookings b where b.booking_date = p_date order by b.id;
end;
$function$;
revoke all on function public.pos_calendar_reservations(date) from public, anon, authenticated;
grant execute on function public.pos_calendar_reservations(date) to authenticated;

CREATE OR REPLACE FUNCTION private.private_booking_member_discount(p_actor uuid, p_venue public.venue_settings, p_date date, p_start numeric, p_duration numeric, p_subtotal numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  amount numeric;
begin
  if p_actor is null or p_subtotal is null or p_subtotal <= 0 then return 0; end if;

  select settings.court_booking_discount_cents / 100.0 into amount
    from public.membership_settings settings
    join lateral (
      select application.plan_id from public.membership_applications application
        where application.user_id = p_actor and application.status = 'approved'
          and application.starts_on <= (now() at time zone 'Asia/Manila')::date
          and application.starts_on <= p_date and p_date < application.expires_on
        order by application.starts_on desc, application.reviewed_at desc, application.id desc limit 1
    ) as active on settings.id = (active.plan_id = 'annual')
    where settings.court_discount_enabled and p_duration >= settings.court_discount_min_hours;

  -- Leave at least one centavo of court rental payable.
  return least(coalesce(amount, 0), greatest(p_subtotal - 0.01, 0));
end;
$function$;
revoke all on function private.private_booking_member_discount(uuid,public.venue_settings,date,numeric,numeric,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_private_booking_member_discount(p_date date, p_start numeric, p_duration numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  venue public.venue_settings%rowtype;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null then raise exception 'Booking: Sign in to see your member price.'; end if;
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0
    or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0
  then raise exception 'Booking: Choose a valid court time.'; end if;

  select * into venue from public.venue_settings where id;
  return private.private_booking_member_discount(auth.uid(), venue, p_date, p_start, p_duration,
    public.quote_schedule_total(to_jsonb(venue), p_date, p_start, p_duration));
end;
$function$;
revoke all on function public.get_private_booking_member_discount(date,numeric,numeric) from public, anon, authenticated;
grant execute on function public.get_private_booking_member_discount(date,numeric,numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_quote_member_walk_in(p_customer uuid, p_date date, p_start numeric, p_duration numeric, p_quantity integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  venue public.venue_settings%rowtype;
  court_amount numeric;
  regular_total numeric;
  discount numeric;
begin
  perform private.pos_require_staff();
  perform private.require_confirmed_walk_in_customer(p_customer);
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0
    or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0 or p_quantity is null or p_quantity not between 0 and 100 then
    raise exception 'Booking: Choose a valid court time and equipment quantity.';
  end if;
  select * into venue from public.venue_settings where id;
  court_amount := public.quote_schedule_total(to_jsonb(venue), p_date, p_start, p_duration);
  if court_amount is null then raise exception 'Booking: Choose an available private-booking time.'; end if;
  regular_total := court_amount + p_quantity * venue.equipment_rental_price;
  discount := private.private_booking_member_discount(p_customer, venue, p_date, p_start, p_duration, court_amount);
  return jsonb_build_object('regularCents', round(regular_total * 100)::bigint,
    'discountCents', round(discount * 100)::bigint, 'totalCents', round((regular_total - discount) * 100)::bigint);
end;
$function$;
revoke all on function public.pos_quote_member_walk_in(uuid,date,numeric,numeric,integer) from public, anon, authenticated;
grant execute on function public.pos_quote_member_walk_in(uuid,date,numeric,numeric,integer) to authenticated;

CREATE OR REPLACE FUNCTION private.quote_member_open_play(p_customer uuid, p_date date, p_start numeric, p_people integer, p_quantity integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  venue public.venue_settings%rowtype;
  session record;
  regular_total numeric;
  discount numeric;
begin
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0
    or p_people is null or p_people not between 1 and 20 or p_quantity is null or p_quantity not between 0 and p_people then
    raise exception 'Booking: Choose a valid open-play session, group size, and equipment quantity.';
  end if;
  select * into venue from public.venue_settings where id;
  select s.rate, s.end_hour into session from public.resolve_schedule_blocks(to_jsonb(venue), p_date) s
    where s.kind = 'open_play' and s.start_hour = p_start;
  if not found or (p_date + session.end_hour * interval '1 hour') at time zone 'Asia/Manila' <= now() then
    raise exception 'Booking: Choose an available open-play session.';
  end if;
  regular_total := session.rate * p_people + p_quantity * venue.equipment_rental_price;
  discount := private.open_play_member_discount(p_customer, p_date, p_start, session.rate);
  return jsonb_build_object('regularCents', round(regular_total * 100)::bigint, 'discountCents', round(discount * 100)::bigint,
    'totalCents', round((regular_total - discount) * 100)::bigint);
end;
$function$;
revoke all on function private.quote_member_open_play(uuid,date,numeric,integer,integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_open_play_member_discount(p_date date, p_start numeric)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then raise exception 'Booking: Sign in to see your member price.'; end if;
  return (private.quote_member_open_play(auth.uid(), p_date, p_start, 1, 0)->>'discountCents')::integer;
end;
$function$;
revoke all on function public.get_open_play_member_discount(date,numeric) from public, anon, authenticated;
grant execute on function public.get_open_play_member_discount(date,numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_quote_member_open_play_walk_in(p_customer uuid, p_date date, p_start numeric, p_people integer, p_quantity integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.pos_require_staff();
  perform private.require_confirmed_walk_in_customer(p_customer);
  return private.quote_member_open_play(p_customer, p_date, p_start, p_people, p_quantity);
end;
$function$;
revoke all on function public.pos_quote_member_open_play_walk_in(uuid,date,numeric,integer,integer) from public, anon, authenticated;
grant execute on function public.pos_quote_member_open_play_walk_in(uuid,date,numeric,integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION private.reserve_scheduled_booking(p_allow_missing_phone boolean, p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; uid uuid:=auth.uid(); booking_id uuid; base numeric; session_end numeric; end_at timestamptz;
begin
  if uid is null then raise exception 'Booking: Please sign in before reserving.'; end if;
  if p_kind is null or p_kind not in ('court','open_play') or p_walk_in is null or p_blocked is null or p_rental is null
    or p_payment_option is null or p_payment_option not in ('full','reservation_fee') or (p_blocked and (not p_walk_in or p_kind<>'court' or p_rental or p_payment_option<>'full')) then
    raise exception 'Booking: Choose a valid reservation and payment option.'; end if;
  if p_walk_in and not (public.is_staff() or (not p_blocked and public.club_role() is not distinct from 'cashier')) then raise exception 'Booking: Staff access is required.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id=true for share;
  if not p_walk_in and not v.booking_enabled then raise exception 'Booking: Reservations are not open yet.'; end if;
  if p_date is null or p_date<(now() at time zone 'Asia/Manila')::date or p_date>(now() at time zone 'Asia/Manila')::date+30 then
    raise exception 'Booking: Choose a date within the next 30 days.'; end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100 or (not p_blocked and ((p_phone is null and not (p_allow_missing_phone and p_walk_in)) or p_phone !~ '^(\+63|0)9[0-9]{9}$')) then
    raise exception 'Booking: Enter a name and valid Philippine mobile number.'; end if;
  if not p_walk_in and (select count(*) from public.bookings where user_id=uid and status in ('awaiting_payment','awaiting_verification'))>=2 then
    raise exception 'Booking: You already have two pending reservations. Complete or cancel one first.'; end if;
  if p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0 then raise exception 'Booking: Choose a start time.'; end if;
  if p_kind='open_play' then
    if p_people is null or p_people not between 1 and 20 then raise exception 'Booking: Choose between 1 and 20 players per reservation.'; end if;
    select s.rate*p_people,s.end_hour into base,session_end from public.resolve_schedule_blocks(to_jsonb(v),p_date) s where s.kind='open_play' and s.start_hour=p_start;
    if not found then raise exception 'Booking: Choose an available open-play session.'; end if;
    p_duration:=session_end-p_start; p_court:=null;
  else
    if p_court is null or not exists (select 1 from public.courts c where c.id=p_court and c.active) or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0 or p_start+p_duration>24 then
      raise exception 'Booking: Choose a valid court and duration.'; end if;
    base:=case when p_blocked then 0 else private.court_quote(to_jsonb(v),p_date,p_start,p_duration,p_court) end;
    if base is null then raise exception 'Booking: Choose an available private-booking time.'; end if;
    p_people:=1;
  end if;
  end_at:=(p_date+(p_start+p_duration)*interval '1 hour') at time zone 'Asia/Manila';
  if (p_kind='court' and (p_date+p_start*interval '1 hour') at time zone 'Asia/Manila'<=now()) or end_at<=now() then
    raise exception 'Booking: Choose a future court time or an open-play session that has not ended.'; end if;
  insert into public.bookings(user_id,court_id,booking_type,booking_date,start_hour,duration,participant_count,
    total_amount,payment_option,status,hold_expires_at,customer_name,customer_phone,equipment_rental,equipment_amount)
  values(case when p_walk_in then null else uid end,p_court,p_kind,p_date,p_start,p_duration,p_people,
    base+case when p_rental then v.equipment_rental_price else 0 end,p_payment_option,
    case when p_blocked then 'blocked' when p_walk_in then 'confirmed' else 'awaiting_payment' end,
    case when p_walk_in then null else least(now()+make_interval(mins=>v.hold_minutes),end_at) end,
    trim(p_name),coalesce(p_phone,''),p_rental,case when p_rental then v.equipment_rental_price else 0 end)
  returning id into booking_id;
  if p_walk_in and not p_blocked and public.is_staff() then perform public.staff_save_booking_finance(booking_id,p_method,p_notes); end if;
  return booking_id;
end;
$function$;
revoke all on function private.reserve_scheduled_booking(boolean,text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.reserve_equipment_booking(p_allow_missing_phone boolean, p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text, p_quantity integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype; booking_id uuid; quantity int; player_limit int;
begin
  if auth.uid() is null then raise exception 'Booking: Please sign in before reserving.'; end if;
  quantity:=coalesce(p_quantity,case when p_rental then 1 else 0 end);
  if quantity not between 0 and 100 or (p_blocked and quantity>0) then
    raise exception 'Booking: Choose a valid number of equipment sets.'; end if;
  -- Reuse the existing user/booking/venue lock order. Any later validation
  -- failure rolls back the whole booking inside the gateway's subtransaction.
  booking_id:=private.reserve_scheduled_booking(p_allow_missing_phone, p_kind,p_date,p_name,p_phone,p_court,p_start,p_duration,p_people,
    quantity>0,p_walk_in,p_blocked,p_method,p_notes,p_payment_option);
  select * into v from public.venue_settings where id=true for share;
  if p_kind='open_play' then player_limit:=p_people;
  else
    select min(coalesce(s.capacity,v.private_court_capacity)) into player_limit
      from private.court_schedule(to_jsonb(v),p_date) s
      where s.kind='court' and (s.court_ids is null or p_court=any(s.court_ids)) and s.start_hour<p_start+p_duration and s.end_hour>p_start;
    player_limit:=coalesce(player_limit,v.private_court_capacity);
  end if;
  if quantity>player_limit then raise exception 'Booking: Equipment sets cannot exceed the number of players allowed in this booking.'; end if;
  if quantity>1 then
    update public.bookings set
      total_amount=total_amount-equipment_amount+equipment_unit_price*quantity,
      equipment_amount=equipment_unit_price*quantity,equipment_quantity=quantity where id=booking_id;
  end if;
  return booking_id;
end;
$function$;
revoke all on function private.reserve_equipment_booking(boolean,text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text,integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_open_play_sessions(p_date date)
 RETURNS TABLE(enabled boolean, start_hour numeric, end_hour numeric, price numeric, capacity integer, players integer, remaining integer, conflict boolean, live_board_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.venue_settings%rowtype;
begin
  if p_date is null or p_date < (now() at time zone 'Asia/Manila')::date or p_date > (now() at time zone 'Asia/Manila')::date + 30 then
    raise exception 'Booking: Choose a date within the next 30 days.';
  end if;
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id = true;
  return query
    select v.booking_enabled, s.start_hour, s.end_hour, s.rate, s.capacity, c.occupied,
      case when s.capacity is null then null::int else greatest(0, s.capacity - c.occupied) end,
      exists (select 1 from public.bookings b where b.booking_date = p_date and b.booking_type = 'court' and (s.court_ids is null or b.court_id=any(s.court_ids))
        and b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked')
        and b.start_hour < s.end_hour and b.start_hour + b.duration > s.start_hour),
      board.id
    from private.court_schedule(to_jsonb(v), p_date) s
    cross join lateral (
      select coalesce(sum(b.participant_count), 0)::int occupied from public.bookings b
      where b.booking_date = p_date and b.booking_type = 'open_play'
        and b.start_hour = s.start_hour and b.start_hour + b.duration = s.end_hour
        and b.status in ('awaiting_payment','awaiting_verification','confirmed')
    ) c
    left join private.paddle_stack_sessions board
      on (board.play_date, board.start_hour, board.end_hour) = (p_date, s.start_hour, s.end_hour)
      and auth.uid() is not null
      and board.closed_at is null
      and now() >= private.paddle_stack_time(board.play_date, board.start_hour)
      and now() < private.paddle_stack_time(board.play_date, board.end_hour + 2)
    where s.kind = 'open_play' and exists(select 1 from public.courts c
      where c.active and (s.court_ids is null or c.id=any(s.court_ids)))
    order by s.start_hour;
end;
$function$;
revoke all on function public.get_open_play_sessions(date) from public, anon, authenticated;
grant execute on function public.get_open_play_sessions(date) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_private_booking_member_discount(p_date date, p_start numeric, p_duration numeric, p_court integer)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  venue public.venue_settings%rowtype;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if auth.uid() is null then raise exception 'Booking: Sign in to see your member price.'; end if;
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0
    or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0
  then raise exception 'Booking: Choose a valid court time.'; end if;

  select * into venue from public.venue_settings where id;
  return private.private_booking_member_discount(auth.uid(), venue, p_date, p_start, p_duration,
    private.court_quote(to_jsonb(venue), p_date, p_start, p_duration, p_court));
end;
$function$;
revoke all on function public.get_private_booking_member_discount(date,numeric,numeric,integer) from public, anon, authenticated;
grant execute on function public.get_private_booking_member_discount(date,numeric,numeric,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_quote_member_walk_in(p_customer uuid, p_date date, p_start numeric, p_duration numeric, p_quantity integer, p_court integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  venue public.venue_settings%rowtype;
  court_amount numeric;
  regular_total numeric;
  discount numeric;
begin
  perform private.pos_require_staff();
  perform private.require_confirmed_walk_in_customer(p_customer);
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23.5 or mod(p_start,0.5)<>0
    or p_duration is null or p_duration not between 1 and 7 or mod(p_duration,0.5)<>0 or p_quantity is null or p_quantity not between 0 and 100 then
    raise exception 'Booking: Choose a valid court time and equipment quantity.';
  end if;
  select * into venue from public.venue_settings where id;
  court_amount := private.court_quote(to_jsonb(venue), p_date, p_start, p_duration, p_court);
  if court_amount is null then raise exception 'Booking: Choose an available private-booking time.'; end if;
  regular_total := court_amount + p_quantity * venue.equipment_rental_price;
  discount := private.private_booking_member_discount(p_customer, venue, p_date, p_start, p_duration, court_amount);
  return jsonb_build_object('regularCents', round(regular_total * 100)::bigint,
    'discountCents', round(discount * 100)::bigint, 'totalCents', round((regular_total - discount) * 100)::bigint);
end;
$function$;
revoke all on function public.pos_quote_member_walk_in(uuid,date,numeric,numeric,integer,integer) from public, anon, authenticated;
grant execute on function public.pos_quote_member_walk_in(uuid,date,numeric,numeric,integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.paddle_stack_open(p_start numeric, p_end numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  venue jsonb;
  player_limit int;
  session_id uuid;
begin
  perform private.pos_require_staff();
  select to_jsonb(v) into venue from public.venue_settings v where v.id for share;
  perform pg_advisory_xact_lock(hashtextextended('ascent-session:' || today::text, 0));
  select p.id into session_id from private.paddle_stack_sessions p
    where (p.play_date, p.start_hour, p.end_hour) = (today, p_start, p_end);
  if found then return session_id; end if;

  select b.capacity into player_limit from public.resolve_schedule_blocks(venue, today) b
    where b.kind = 'open_play' and b.start_hour = p_start and b.end_hour = p_end;
  if not found or now() >= private.paddle_stack_time(today, p_end) then
    raise exception 'Paddle Stack: Choose an upcoming or current open-play session.';
  end if;
  if coalesce(cardinality(private.session_courts(venue,today,p_start,p_end)),0)=0 then
    raise exception 'Paddle Stack: There are no active courts.';
  end if;

  insert into private.paddle_stack_sessions(play_date, start_hour, end_hour, capacity)
    values (today, p_start, p_end, player_limit) returning id into session_id;
  insert into private.paddle_stack_courts(session_id, court_id, name)
    select session_id, id, name from public.courts where active and id=any(private.session_courts(venue,today,p_start,p_end));
  return session_id;
end;
$function$;
revoke all on function public.paddle_stack_open(numeric,numeric) from public, anon, authenticated;
grant execute on function public.paddle_stack_open(numeric,numeric) to authenticated;

CREATE OR REPLACE FUNCTION private.club_coach_action(op text, payload jsonb, actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  l private.club_lessons; b public.bookings;
  d date:=(payload->>'day')::date; h numeric:=(payload->>'start')::numeric;
begin
  if op='publish' then
    perform private.pos_require_staff(true);
    if private.paddle_stack_time(d,h)<=now() or d>(now() at time zone 'Asia/Manila')::date+30
      then raise exception 'Club: Choose a future time within 30 days.'; end if;
    if (payload->>'end')::numeric not between h+1 and least(h+7,24) then
      raise exception 'Club: Choose an end time 1 to 7 hours after the start.';
    end if;
    insert into private.club_lessons(coach,day,start_hour,end_hour,fee)
      values(btrim(payload->>'name'),d,h,(payload->>'end')::numeric,(payload->>'fee')::int);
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
end $function$;

CREATE OR REPLACE FUNCTION public.reserve_scheduled_booking_internal(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.reserve_scheduled_booking(false, p_kind, p_date, p_name, p_phone, p_court, p_start,
    p_duration, p_people, p_rental, p_walk_in, p_blocked, p_method, p_notes, p_payment_option);
$function$;
revoke all on function public.reserve_scheduled_booking_internal(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reserve_equipment_booking(p_kind text, p_date date, p_name text, p_phone text, p_court integer DEFAULT NULL::integer, p_start numeric DEFAULT NULL::numeric, p_duration numeric DEFAULT 1, p_people integer DEFAULT 1, p_rental boolean DEFAULT false, p_walk_in boolean DEFAULT false, p_blocked boolean DEFAULT false, p_method text DEFAULT 'cash'::text, p_notes text DEFAULT ''::text, p_payment_option text DEFAULT 'full'::text, p_quantity integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.reserve_equipment_booking(false, p_kind, p_date, p_name, p_phone, p_court, p_start,
    p_duration, p_people, p_rental, p_walk_in, p_blocked, p_method, p_notes, p_payment_option, p_quantity);
$function$;
revoke all on function public.reserve_equipment_booking(text,date,text,text,integer,numeric,numeric,integer,boolean,boolean,boolean,text,text,text,integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.open_play_member_discount(p_customer uuid, p_date date, p_start numeric, p_price numeric)
 RETURNS numeric
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce((
    select least(settings.open_play_discount_cents / 100.0, greatest(p_price - settings.open_play_member_floor_cents / 100.0, 0))
    from public.membership_settings settings
    join lateral (
      select application.plan_id from public.membership_applications application
      where application.user_id = p_customer and application.status = 'approved'
        and application.starts_on <= (now() at time zone 'Asia/Manila')::date
        and application.starts_on <= p_date and p_date < application.expires_on
      order by application.starts_on desc, application.reviewed_at desc, application.id desc limit 1
    ) as member on settings.id = (member.plan_id = 'annual')
    where settings.open_play_discount_enabled and not exists (
      select 1 from public.bookings b
      where b.user_id = p_customer and b.booking_type = 'open_play' and b.booking_date = p_date and b.start_hour = p_start
        and b.membership_discount_amount > 0 and b.status in ('awaiting_payment', 'awaiting_verification', 'confirmed')
        and (b.status <> 'awaiting_payment' or b.hold_expires_at > now())
    )
  ), 0);
$function$;
revoke all on function private.open_play_member_discount(uuid,date,numeric,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pos_book_member_open_play_walk_in(p_key uuid, p_customer uuid, p_date date, p_name text, p_phone text, p_start numeric, p_people integer, p_quantity integer, p_payment_option text, p_method text, p_reference text, p_verified boolean, p_collected_cents bigint, p_expected_total_cents bigint, p_notes text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.book_member_walk_in(p_key, p_customer, p_date, p_name, p_phone, null, p_start, 1,
    'open_play', p_people, p_quantity, p_payment_option, p_method, p_reference, p_verified, p_collected_cents, p_expected_total_cents, p_notes);
$function$;
revoke all on function public.pos_book_member_open_play_walk_in(uuid,uuid,date,text,text,numeric,integer,integer,text,text,text,boolean,bigint,bigint,text) from public, anon, authenticated;
grant execute on function public.pos_book_member_open_play_walk_in(uuid,uuid,date,text,text,numeric,integer,integer,text,text,text,boolean,bigint,bigint,text) to authenticated;

CREATE OR REPLACE FUNCTION public.open_play_attendance()
 RETURNS TABLE(play_date date, start_hour numeric, end_hour numeric, capacity integer, checked_in integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.open_play_attendance() from public, anon, authenticated;
grant execute on function public.open_play_attendance() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.pos_book_member_walk_in(p_key uuid, p_customer uuid, p_date date, p_name text, p_phone text, p_court integer, p_start numeric, p_duration numeric, p_quantity integer, p_payment_option text, p_method text, p_reference text, p_verified boolean, p_collected_cents bigint, p_expected_total_cents bigint, p_notes text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.book_member_walk_in(p_key, p_customer, p_date, p_name, p_phone, p_court, p_start, p_duration,
    'court', 1, p_quantity, p_payment_option, p_method, p_reference, p_verified, p_collected_cents, p_expected_total_cents, p_notes);
$function$;
revoke all on function public.pos_book_member_walk_in(uuid,uuid,date,text,text,integer,numeric,numeric,integer,text,text,text,boolean,bigint,bigint,text) from public, anon, authenticated;
grant execute on function public.pos_book_member_walk_in(uuid,uuid,date,text,text,integer,numeric,numeric,integer,text,text,text,boolean,bigint,bigint,text) to authenticated;

CREATE OR REPLACE FUNCTION public.pos_book_account_walk_in(p_key uuid, p_customer uuid, p_kind text, p_date date, p_court integer, p_start numeric, p_duration numeric, p_people integer, p_quantity integer, p_payment_option text, p_method text, p_reference text, p_verified boolean, p_collected_cents bigint, p_expected_total_cents bigint, p_notes text)
 RETURNS uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.book_member_walk_in(p_key, p_customer, p_date, null, null, p_court, p_start, p_duration, p_kind,
    p_people, p_quantity, p_payment_option, p_method, p_reference, p_verified, p_collected_cents, p_expected_total_cents, p_notes);
$function$;
revoke all on function public.pos_book_account_walk_in(uuid,uuid,text,date,integer,numeric,numeric,integer,integer,text,text,text,boolean,bigint,bigint,text) from public, anon, authenticated;
grant execute on function public.pos_book_account_walk_in(uuid,uuid,text,date,integer,numeric,numeric,integer,integer,text,text,text,boolean,bigint,bigint,text) to authenticated;

CREATE OR REPLACE FUNCTION private.paddle_stack_my_final_sessions()
 RETURNS TABLE(session_id uuid, play_date date, start_hour numeric, end_hour numeric, player_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select s.id, s.play_date, s.start_hour, s.end_hour, p.id
  from private.paddle_stack_players p
  join private.paddle_stack_sessions s on s.id = p.session_id
  where p.user_id = (select auth.uid()) and private.paddle_stack_finalized_at(s) is not null
    and exists (select 1 from private.paddle_stack_games g
      where g.session_id = s.id and g.finished_at is not null and cardinality(g.points) > 0);
$function$;
revoke all on function private.paddle_stack_my_final_sessions() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
