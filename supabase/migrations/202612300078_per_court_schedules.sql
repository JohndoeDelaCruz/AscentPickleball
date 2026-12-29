begin;

-- Omitted court_ids means all active courts, including courts added later.
-- Keep the legacy resolver and its callers compatible, including override precedence.
create function private.court_schedule(p_venue jsonb, p_date date)
returns table(block_id text, start_hour int, end_hour int, kind text, rate numeric, capacity int, court_ids int[])
language sql immutable set search_path = '' as $$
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
$$;

create function private.court_quote(p_venue jsonb, p_date date, p_start int, p_duration int, p_court int)
returns numeric language sql immutable set search_path = '' as $$
  select case when p_start between 0 and 23 and p_duration between 1 and 7 and count(*) = p_duration
    then sum(b.rate) end
  from generate_series(p_start,p_start+p_duration-1) h
  join private.court_schedule(p_venue,p_date) b on b.kind='court' and h>=b.start_hour and h<b.end_hour
    and (b.court_ids is null or p_court = any(b.court_ids))
$$;

-- Paddle Stack snapshots the assigned courts when opened. Never silently reassign
-- an active board or reopen it against another court's private schedule.
create function private.session_courts(p_venue jsonb, p_date date, p_start int, p_end int)
returns int[] language sql stable set search_path = '' as $$
  select array(select c.id::int from public.courts c where c.active
    and (b.court_ids is null or c.id = any(b.court_ids)) order by c.id)
  from private.court_schedule(p_venue,p_date) b
  where b.kind='open_play' and (b.start_hour,b.end_hour)=(p_start,p_end)
$$;
revoke all on function private.court_schedule(jsonb,date), private.court_quote(jsonb,date,int,int,int),
  private.session_courts(jsonb,date,int,int) from public, anon, authenticated;

-- Keep the existing booking, permission and accounting checks. Abort the migration
-- if an expected definition has changed instead of installing a partial update.
create function pg_temp.patch_schedule(target regprocedure, original text, replacement text)
returns void language plpgsql as $$
declare definition text := pg_get_functiondef(target);
begin
  if array_length(string_to_array(definition,original),1) is distinct from 2 then
    raise exception 'Expected one patch location in %', target;
  end if;
  execute replace(definition, original, replacement);
end;
$$;

select pg_temp.patch_schedule('public.validate_schedule_blocks(jsonb)',
  $old$    if jsonb_array_length(b->'days') not between 1 and 7$old$,
  $new$    if b ? 'court_ids' then
      if jsonb_typeof(b->'court_ids') is distinct from 'array' or jsonb_array_length(b->'court_ids')=0 then
        raise exception 'Booking: Select at least one court for each block.'; end if;
      if (select count(distinct c.id) from jsonb_array_elements(b->'court_ids') item
          join public.courts c on item=to_jsonb(c.id) and c.active) <> jsonb_array_length(b->'court_ids') then
        raise exception 'Booking: Choose each active court only once per block.'; end if;
    end if;
    if jsonb_array_length(b->'days') not between 1 and 7$new$);

-- Open play has a single shared queue and capacity for a time window.
select pg_temp.patch_schedule('public.validate_schedule_blocks(jsonb)',
  $old$and exists(select 1 from jsonb_array_elements_text(a.b->'days') ad$old$,
  $new$and ((a.b->>'kind'='open_play' and c.b->>'kind'='open_play')
        or not (a.b ? 'court_ids') or not (c.b ? 'court_ids')
        or exists(select 1 from jsonb_array_elements(a.b->'court_ids') x where c.b->'court_ids' @> jsonb_build_array(x)))
      and exists(select 1 from jsonb_array_elements_text(a.b->'days') ad$new$);

select pg_temp.patch_schedule('public.get_booking_schedule(date)',
  'public.resolve_schedule_blocks(', 'private.court_schedule(');
select pg_temp.patch_schedule('public.get_booking_schedule(date)',
  $old$'capacity',s.capacity) order by s.start_hour$old$,
  $new$'capacity',s.capacity) || case when s.court_ids is null then '{}'::jsonb
    else jsonb_build_object('court_ids',s.court_ids) end order by s.start_hour$new$);

select pg_temp.patch_schedule('public.protect_schedule_config()',
  'public.quote_schedule_total(to_jsonb(new),b.booking_date,b.start_hour,b.duration)',
  'private.court_quote(to_jsonb(new),b.booking_date,b.start_hour,b.duration,b.court_id)');
select pg_temp.patch_schedule('public.protect_schedule_config()',
  '  return new;',
  $new$  if exists (
    select 1 from private.paddle_stack_sessions ps
    where ps.closed_at is null and ps.play_date >= (now() at time zone 'Asia/Manila')::date
      and now() < private.paddle_stack_time(ps.play_date,ps.end_hour)
      and not exists (
        select 1 from private.court_schedule(to_jsonb(new),ps.play_date) slot
        where slot.kind='open_play' and (slot.start_hour,slot.end_hour)=(ps.start_hour,ps.end_hour)
          and slot.capacity is not distinct from ps.capacity
          and private.session_courts(to_jsonb(new),ps.play_date,ps.start_hour,ps.end_hour)
            = array(select pc.court_id::int from private.paddle_stack_courts pc where pc.session_id=ps.id order by pc.court_id)
      )
  ) then raise exception 'Booking: Finish the active Paddle Stack session before changing its time, courts or capacity.'; end if;
  if exists (
    select 1 from public.bookings slot
    where slot.status='blocked' and slot.booking_date >= (now() at time zone 'Asia/Manila')::date
      and exists(select 1 from public.bookings pass where pass.booking_date=slot.booking_date
        and pass.booking_type='open_play' and pass.status in ('awaiting_payment','awaiting_verification','confirmed')
        and (pass.status<>'awaiting_payment' or pass.hold_expires_at>now())
        and pass.start_hour<slot.start_hour+slot.duration and slot.start_hour<pass.start_hour+pass.duration
        and slot.court_id=any(private.session_courts(to_jsonb(new),pass.booking_date,pass.start_hour,pass.start_hour+pass.duration)))
  ) then raise exception 'Booking: A court block conflicts with existing open-play passes.'; end if;
  return new;$new$);

select pg_temp.patch_schedule('private.reserve_scheduled_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text)',
  'public.quote_schedule_total(to_jsonb(v),p_date,p_start,p_duration)',
  'private.court_quote(to_jsonb(v),p_date,p_start,p_duration,p_court)');
select pg_temp.patch_schedule('private.reserve_equipment_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,integer)',
  $old$public.resolve_schedule_blocks(to_jsonb(v),p_date) s$old$,
  $new$private.court_schedule(to_jsonb(v),p_date) s$new$);
select pg_temp.patch_schedule('private.reserve_equipment_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,integer)',
  $old$where s.kind='court'$old$, $new$where s.kind='court' and (s.court_ids is null or p_court=any(s.court_ids))$new$);

select pg_temp.patch_schedule('public.enforce_configured_schedule()',
  'public.quote_schedule_total(to_jsonb(v),new.booking_date,new.start_hour,new.duration)',
  'private.court_quote(to_jsonb(v),new.booking_date,new.start_hour,new.duration,new.court_id)');
select pg_temp.patch_schedule('public.enforce_configured_schedule()',
  $old$b.booking_date=new.booking_date and b.booking_type='open_play' and b.id<>new.id$old$,
  $new$b.booking_date=new.booking_date and b.booking_type='open_play' and b.id<>new.id
        and new.court_id=any(private.session_courts(to_jsonb(v),b.booking_date,b.start_hour,b.start_hour+b.duration))$new$);
select pg_temp.patch_schedule('public.enforce_configured_schedule()',
  'public.resolve_schedule_blocks(', 'private.court_schedule(');
select pg_temp.patch_schedule('public.enforce_configured_schedule()',
  $old$if not found then raise exception 'Booking: Choose an available open-play session.'$old$,
  $new$if not found or not exists(select 1 from public.courts c where c.active
      and (s.court_ids is null or c.id=any(s.court_ids))) then raise exception 'Booking: Choose an available open-play session.'$new$);
select pg_temp.patch_schedule('public.enforce_configured_schedule()',
  $old$b.booking_type='court' and b.id<>new.id$old$,
  $new$b.booking_type='court' and b.id<>new.id and (s.court_ids is null or b.court_id=any(s.court_ids))$new$);

select pg_temp.patch_schedule('public.get_open_play_sessions(date)',
  'public.resolve_schedule_blocks(', 'private.court_schedule(');
select pg_temp.patch_schedule('public.get_open_play_sessions(date)',
  $old$b.booking_type = 'court'$old$, $new$b.booking_type = 'court' and (s.court_ids is null or b.court_id=any(s.court_ids))$new$);
select pg_temp.patch_schedule('public.get_open_play_sessions(date)',
  $old$where s.kind = 'open_play'$old$,
  $new$where s.kind = 'open_play' and exists(select 1 from public.courts c
      where c.active and (s.court_ids is null or c.id=any(s.court_ids)))$new$);

-- Keep the old argument lists available to clients using all-court schedules.
CREATE OR REPLACE FUNCTION public.get_private_booking_member_discount(p_date date, p_start integer, p_duration integer, p_court integer)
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
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23
    or p_duration is null or p_duration not between 1 and 7
  then raise exception 'Booking: Choose a valid court time.'; end if;

  select * into venue from public.venue_settings where id;
  return private.private_booking_member_discount(auth.uid(), venue, p_date, p_start, p_duration,
    private.court_quote(to_jsonb(venue), p_date, p_start, p_duration, p_court));
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pos_quote_member_walk_in(p_customer uuid, p_date date, p_start integer, p_duration integer, p_quantity integer, p_court integer)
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
  if p_date is null or p_date not between today and today + 30 or p_start is null or p_start not between 0 and 23
    or p_duration is null or p_duration not between 1 and 7 or p_quantity is null or p_quantity not between 0 and 100 then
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
$function$
;
revoke all on function public.get_private_booking_member_discount(date,int,int,int),
  public.pos_quote_member_walk_in(uuid,date,int,int,int,int) from public, anon, authenticated;
grant execute on function public.get_private_booking_member_discount(date,int,int,int),
  public.pos_quote_member_walk_in(uuid,date,int,int,int,int) to authenticated;

select pg_temp.patch_schedule('public.paddle_stack_open(integer,integer)',
  'if not exists (select 1 from public.courts where active) then',
  $new$if coalesce(cardinality(private.session_courts(venue,today,p_start,p_end)),0)=0 then$new$);
select pg_temp.patch_schedule('public.paddle_stack_open(integer,integer)',
  'select session_id, id, name from public.courts where active;',
  'select session_id, id, name from public.courts where active and id=any(private.session_courts(venue,today,p_start,p_end));');

select pg_temp.patch_schedule('public.paddle_stack_reopen(uuid,timestamptz)',
  '  -- Scorer links expired when the session closed.',
  $new$  if private.session_courts(venue,session.play_date,session.start_hour,session.end_hour)
    is distinct from array(select c.court_id::int from private.paddle_stack_courts c where c.session_id=p_session order by c.court_id) then
    raise exception 'Paddle Stack: The courts assigned to this session have changed.';
  end if;
  -- Scorer links expired when the session closed.$new$);

-- Prevent a saved assignment from pointing to a court that can no longer host it.
-- The existing court RPCs already hold the venue lock before these changes.
create function private.check_court_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and (not old.active or new.active) then return new; end if;
  if exists (
    select 1 from public.venue_settings v where v.id and (
      v.schedule_config->'weekly' @> jsonb_build_array(jsonb_build_object('court_ids',jsonb_build_array(old.id)))
      or exists(select 1 from jsonb_array_elements(v.schedule_config->'overrides') period
        where period->'blocks' @> jsonb_build_array(jsonb_build_object('court_ids',jsonb_build_array(old.id))))
    )
  ) then raise exception 'Booking: Remove this court from its assigned weekly and temporary time blocks first.'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.check_court_assignment() from public, anon, authenticated;
create trigger check_court_assignment before delete or update of active on public.courts
  for each row execute function private.check_court_assignment();

select pg_temp.patch_schedule('public.save_court(integer,text,boolean,integer)',
  $old$or b.booking_type='open_play'$old$,
  $new$or (b.booking_type='open_play' and p_id=any(private.session_courts(
        (select to_jsonb(v) from public.venue_settings v where v.id),b.booking_date,b.start_hour,b.start_hour+b.duration)))$new$);
select pg_temp.patch_schedule('public.delete_court(integer,integer)',
  $old$where b.booking_type='open_play'$old$,
  $new$where b.booking_type='open_play' and p_id=any(private.session_courts(
        (select to_jsonb(v) from public.venue_settings v where v.id),b.booking_date,b.start_hour,b.start_hour+b.duration))$new$);

create function public.save_court_schedule(p_config jsonb, p_expected jsonb)
returns void language sql security invoker set search_path = '' as $$
  select public.save_booking_schedule(p_config, p_expected)
$$;
revoke all on function public.save_court_schedule(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_court_schedule(jsonb,jsonb) to authenticated;

drop function pg_temp.patch_schedule(regprocedure,text,text);
notify pgrst, 'reload schema';
commit;
