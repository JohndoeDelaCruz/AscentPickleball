import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { migrateVenue } from "./migrate-venue";
import { addDays, calculateCourtTotal, courtScheduleLabel, privateEquipmentLimit } from "../src/lib/booking";
import { resolveSchedule, scheduleConfigSchema } from "../src/lib/schedule";
import { schedulePreview } from "../src/lib/schedule-preview";
import { defaultVenue } from "../src/lib/types";

const days = [1, 2, 3, 4, 5, 6, 7];
const first = { id: "first", kind: "court" as const, days, court_ids: [1], start: 17, end: 22, rate: 200, capacity: 8 };
const second = { ...first, id: "second", court_ids: [2], end: 18, rate: 150, capacity: 4 };
const session = { ...second, id: "play", kind: "open_play" as const, start: 18, end: 22, rate: 100, capacity: 12 };
const weekly = [first, second, session];

test("a private reservation can end exactly when its court switches to shared play", () => {
  const date = "2027-01-01";
  const venue = { ...defaultVenue, schedule_config: { weekly, overrides: [] } };
  assert.equal(scheduleConfigSchema.safeParse(venue.schedule_config).success, true);
  assert.equal(schedulePreview(weekly).overlaps.size, 0);
  assert.equal(calculateCourtTotal(venue, 17, 5, date, 1), 1000);
  assert.equal(calculateCourtTotal(venue, 17, 1, date, 2), 150);
  assert.equal(calculateCourtTotal(venue, 17, 2, date, 2), null);
  assert.equal(courtScheduleLabel(venue, date, 18, 1, 1), null);
  assert.equal(courtScheduleLabel(venue, date, 18, 1, 2), "Open play");
  assert.equal(privateEquipmentLimit(venue, date, 17, 1, 1), 8);
  assert.equal(privateEquipmentLimit(venue, date, 17, 1, 2), 4);
  for (const invalid of [
    [first, { ...session, court_ids: [1] }], [first, { ...session, court_ids: undefined }],
    [{ ...first, court_ids: [] }], [{ ...first, court_ids: [1, 1] }],
    [session, { ...session, id: "duplicate", court_ids: [1] }],
  ]) assert.equal(scheduleConfigSchema.safeParse({ weekly: invalid, overrides: [] }).success, false);
  assert.equal(schedulePreview([first, second, { ...session, court_ids: [1] }]).overlaps.size, 2);
});

async function withBookingDatabase(run: (context: {
  db: PGlite;
  manager: string;
  player: string;
  guest: string;
  date: string;
  call: <T>(user: string, rpc: string, args: unknown[]) => Promise<T>;
}) => Promise<void>) {
  const db = new PGlite({ extensions: { btree_gist } });
  const manager = randomUUID(), player = randomUUID(), guest = randomUUID();
  async function call<T>(user: string, rpc: string, args: unknown[]) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await db.exec("set role authenticated");
    try {
      const params = args.map((_, i) => "$" + (i + 1)).join(",");
      return (await db.query<{ result: T }>(`select public.${rpc}(${params}) as result`, args)).rows[0].result;
    } finally { await db.exec("reset role"); }
  }
  try {
    await migrateVenue(db);
    await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'admin@example.test',now()), ($2,'player@example.test',now()), ($3,'guest@example.test',now())", [manager, player, guest]);
    await db.query("insert into public.staff_members(user_id,role) values($1,'manager')", [manager]);
    await db.exec("update public.venue_settings set booking_enabled=true,gcash_name='Club',gcash_qr_url='https://example.com/qr.png'");
    const date = (await db.query<{ day: string }>("select ((now() at time zone 'Asia/Manila')::date+1)::text as day")).rows[0].day;
    await run({ db, manager, player, guest, date, call });
  } finally { await db.close(); }
}

test("both member plans discount each private court hour online and at the counter", async () => {
  await withBookingDatabase(async ({ db, manager, player, guest, date, call }) => {
    const schedule = { weekly: [{ ...first, start: 16, end: 23 }], overrides: [] };
    await call(manager, "save_court_schedule", [JSON.stringify(schedule), null]);
    await db.exec("update public.venue_settings set equipment_rental_price = 30");
    const quote = (user: string, duration: number, quantity = 0) =>
      call<{ regularCents: number; discountCents: number; totalCents: number }>(
        manager, "pos_quote_member_walk_in", [user, date, 16, duration, quantity, 1]);
    assert.equal((await quote(player, 2)).totalCents, 40000);
    for (const [account, plan] of [[player, "annual"], [guest, "six-month"]]) {
      await db.query(`
        insert into public.membership_applications (user_id, plan_id, plan_name, price_cents, status,
          gcash_name, gcash_number, gcash_qr_url, payment_reference, submitted_at, reviewed_at, starts_on, expires_on)
        values ($1, $2, 'Member plan', 50000, 'approved', 'Ascent', '', '', $3, now(), now(), $4::date - 1, $4::date + 90)`,
        [account, plan, "MEMBER-" + plan, date]);
      for (const duration of [1, 1.5, 2, 7]) {
        const discount = await call(account, "get_private_booking_member_discount", [date, 16, duration, 1]);
        assert.equal(Number(discount), 30 * duration);
        assert.deepEqual(await quote(account, duration), {
          regularCents: 20000 * duration, discountCents: 3000 * duration, totalCents: 17000 * duration,
        });
      }
    }

    const reserve = (expected: number) => call<{ id?: string; error?: string }>(
      player, "request_customer_booking_v2", ["reserve_court", JSON.stringify({
        booking_date: date, customer_name: "Member Online", customer_phone: "09171234567",
        court_id: 1, start_hour: 16, duration: 2, expected_total_cents: expected, payment_option: "reservation_fee",
      })]);
    assert.match((await reserve(37000)).error ?? "", /price changed/);
    const online = await reserve(34000);
    assert.ok(online.id, online.error);
    const amounts = async (id: string) => (await db.query(`
      select membership_discount_amount::float as discount, total_amount::float as total,
        initial_payment_amount::float as due from public.bookings where id = $1`, [id])).rows[0];
    assert.deepEqual(await amounts(online.id), { discount: 60, total: 340, due: 170 });

    await call(manager, "pos_open_shift", [0]);
    const walkIn = await call<string>(manager, "pos_book_member_walk_in", [
      randomUUID(), guest, date, "Member Walk In", "09171234567", 1, 18, 1.5, 1,
      "full", "cash", "", true, 28500, 28500, "",
    ]);
    assert.deepEqual(await amounts(walkIn), { discount: 45, total: 285, due: 285 });
  });
});

test("court assignments survive the Supabase booking, quote, and Paddle Stack paths", async () => {
  await withBookingDatabase(async ({ db, manager, player, guest, date, call }) => {
    const override = { id: "split", name: "Split evening", start_date: date, end_date: date, blocks: weekly };
    const config = { weekly: [{ ...session, start: 0.5, end: 24 }], overrides: [override] };
    const save = (next: unknown, previous: unknown = null) =>
      call(manager, "save_court_schedule", [JSON.stringify(next), previous && JSON.stringify(previous)]);
    await assert.rejects(call(player, "save_court_schedule", [JSON.stringify(config), null]), /Staff access/);
    await assert.rejects(save({ weekly: [first, { ...session, court_ids: [1] }], overrides: [] }), /overlap/);
    await assert.rejects(save({ weekly: [{ ...first, court_ids: [99] }], overrides: [] }), /active court/);
    await save(config);
    const revision = (await db.query<{ revision: number }>("select revision from public.courts where id=2")).rows[0].revision;
    await assert.rejects(call(manager, "save_court", [2, "Court 2", false, revision]), /assigned weekly/);
    const schedule = await call<ReturnType<typeof resolveSchedule>>(player, "get_booking_schedule", [date]);
    assert.deepEqual(schedule.blocks.find(b => b.id === "play")?.court_ids, [2]);
    assert.equal(schedule.override?.id, "split");
    const board = await call<string>(manager, "paddle_stack_open", [0.5, 24]);
    const result = await call<{ courts: { id: number }[] }>(manager, "get_paddle_stack", [board]);
    assert.deepEqual(result.courts.map(c => c.id), [2]);
    await assert.rejects(save({ ...config, weekly: [{ ...config.weekly[0], court_ids: [1] }] }, config), /Paddle Stack/);
    const quote = (id: number) => call<{ regularCents: number }>(manager, "pos_quote_member_walk_in", [player, date, 17, 1, 0, id]);
    assert.equal((await quote(1)).regularCents, 20000);
    assert.equal((await quote(2)).regularCents, 15000);
    const reserve = (user: string, fields: object, action = "reserve_court") =>
      call<{ id?: string; error?: string }>(user, "request_customer_booking_v2", [action, JSON.stringify({
        booking_date: date, customer_name: "Sample Player", customer_phone: "09171234567", ...fields,
      })]);
    assert.ok((await reserve(guest, { court_id: 2, start_hour: 17, duration: 2 })).error);
    assert.ok((await reserve(player, { court_id: 2, start_hour: 17, duration: 1 })).id);
    assert.ok((await reserve(player, { court_id: 1, start_hour: 18, duration: 3 })).id);
    const availability = () => db.query<{ remaining: number; conflict: boolean }>(
      "select remaining,conflict from public.get_open_play_sessions($1)", [date]);
    assert.deepEqual((await availability()).rows, [{ remaining: 12, conflict: false }]);
    assert.ok((await reserve(guest, { start_hour: 18, participant_count: 3 }, "reserve_open_play")).id);
    assert.deepEqual((await availability()).rows, [{ remaining: 9, conflict: false }]);
    const block = (court: number) => call(manager, "reserve_staff_equipment_booking",
      ["court", date, "Maintenance", "", court, 21, 1, 1, false, true]);
    await assert.rejects(block(2), /open-play passes/);
    assert.ok(await block(1));
    assert.deepEqual((await availability()).rows, [{ remaining: 9, conflict: false }]);
    assert.ok((await reserve(guest, { start_hour: 18, participant_count: 10 }, "reserve_open_play")).error);
    await assert.rejects(save({ ...config, overrides: [{ ...override, blocks: [second, session] }] }, config), /conflicts with reservation/);

    // Keep the existing whole-hour reservations and add a split schedule on a new day.
    const next = addDays(date, 1);
    const split = [
      { ...first, start: 16.5, end: 18, rate: 100.01 },
      { ...first, id: "late", start: 18, end: 24, rate: 200.01 },
      { ...second, start: 17, end: 18.5 },
      { ...session, start: 18.5, end: 22.5 },
    ];
    const withSplit = (blocks: typeof split) => ({
      ...config, overrides: [override, { ...override, id: "halves", start_date: next, end_date: next, blocks }],
    });
    await assert.rejects(save(withSplit([{ ...split[0], start: 16.25 }]), config), /30-minute/);
    await save(withSplit(split), config);
    const price = (start: number, duration: number, court = 1) =>
      call<{ regularCents: number }>(manager, "pos_quote_member_walk_in", [player, next, start, duration, 0, court]);
    assert.equal((await price(17.5, 1)).regularCents, 15001);
    assert.equal((await price(17, 1.5, 2)).regularCents, 22500);
    await assert.rejects(price(17.5, 1.5, 2), /available|court time/);
    const sessions = await db.query<{ from_hour: number; to_hour: number }>(
      "select start_hour::float as from_hour, end_hour::float as to_hour from public.get_open_play_sessions($1)", [next]);
    assert.deepEqual(sessions.rows, [{ from_hour: 18.5, to_hour: 22.5 }]);
    const latePlayer = randomUUID(), passHolder = randomUUID();
    await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'late@example.test',now()), ($2,'pass@example.test',now())", [latePlayer, passHolder]);
    const book = (start: number, duration: number) =>
      reserve(latePlayer, { booking_date: next, court_id: 1, start_hour: start, duration });
    const privateBooking = await book(22.5, 1.5);
    assert.ok(privateBooking.id, privateBooking.error);
    assert.equal((await db.query<{ amount: number }>("select total_amount::float as amount from public.bookings where id=$1",
      [privateBooking.id])).rows[0].amount, 300.02);
    assert.match((await book(22, 1)).error ?? "", /available|taken|reserved|booked/i);
    assert.ok((await book(20.25, 1)).error);
    assert.ok((await book(20, 1.25)).error);
    assert.ok((await book(20, 0.5)).error);
    assert.ok(await call(manager, "reserve_staff_equipment_booking",
      ["court", next, "Maintenance", "", 1, 21, 1.5, 1, false, true]));
    assert.deepEqual((await db.query("select start_hour::float, duration::float from public.get_availability($1) order by start_hour", [next])).rows,
      [{ start_hour: 21, duration: 1.5 }, { start_hour: 22.5, duration: 1.5 }]);
    const pass = await reserve(passHolder, { booking_date: next, start_hour: 18.5, participant_count: 2 }, "reserve_open_play");
    assert.ok(pass.id, pass.error);
    assert.deepEqual((await db.query("select start_hour::float, duration::float, total_amount::float from public.bookings where id=$1",
      [pass.id])).rows, [{ start_hour: 18.5, duration: 4, total_amount: 200 }]);
    await assert.rejects(save(withSplit([{ ...split[0] }, { ...split[1], end: 23.5 }, ...split.slice(2)]), withSplit(split)), /conflicts with reservation/);
  });
});
