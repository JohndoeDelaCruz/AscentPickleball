import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { migrateVenue } from "./migrate-venue";
import { calculateCourtTotal, courtScheduleLabel, privateEquipmentLimit } from "../src/lib/booking";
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

test("court assignments survive the Supabase booking, quote, and Paddle Stack paths", async () => {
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
    const override = { id: "split", name: "Split evening", start_date: date, end_date: date, blocks: weekly };
    const config = { weekly: [{ ...session, start: 0, end: 24 }], overrides: [override] };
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
    const board = await call<string>(manager, "paddle_stack_open", [0, 24]);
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
  } finally { await db.close(); }
});
