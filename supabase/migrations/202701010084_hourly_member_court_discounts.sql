begin;

-- Expose the billing unit with the plan so clients can also read pre-084 settings.
alter table public.membership_settings
  add column if not exists court_discount_per_hour boolean not null default false;

-- Migrate the original ₱30 / two-hour offer. Keep custom amounts and minimums.
update public.membership_settings
set court_discount_per_hour = true,
    court_discount_min_hours = case
      when court_booking_discount_cents = 3000 and court_discount_min_hours = 2 then 1
      else court_discount_min_hours
    end,
    court_discount_revision = court_discount_revision + 1
where not court_discount_per_hour;

alter table public.membership_settings alter column court_discount_per_hour set default true;

-- Shared by online quotes, the reservation trigger and linked walk-in quotes and sales.
create or replace function private.private_booking_member_discount(
  p_actor uuid, p_venue public.venue_settings, p_date date, p_start numeric, p_duration numeric, p_subtotal numeric
) returns numeric language plpgsql stable set search_path = '' as $$
declare
  amount numeric;
begin
  if p_actor is null or p_subtotal is null or p_subtotal <= 0 then return 0; end if;

  select round(settings.court_booking_discount_cents *
    (case when settings.court_discount_per_hour then p_duration else 1 end)) / 100.0
  into amount
  from public.membership_settings settings
  join lateral (
    select application.plan_id from public.membership_applications application
    where application.user_id = p_actor and application.status = 'approved'
      and application.starts_on <= (now() at time zone 'Asia/Manila')::date
      and application.starts_on <= p_date and p_date < application.expires_on
    order by application.starts_on desc, application.reviewed_at desc, application.id desc limit 1
  ) as active on settings.id = (active.plan_id = 'annual')
  where settings.court_discount_enabled and p_duration >= settings.court_discount_min_hours;

  -- Leave at least one centavo payable on the court rental alone.
  return least(coalesce(amount, 0), greatest(p_subtotal - 0.01, 0));
end;
$$;

revoke all on function private.private_booking_member_discount(uuid,public.venue_settings,date,numeric,numeric,numeric)
  from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
