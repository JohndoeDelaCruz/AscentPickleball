import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { migrateVenue } from "./migrate-venue";
import { addDays, localDate } from "../src/lib/booking";
import { standings, type Responses, type View } from "../src/lib/ascent-club";

test("Ascent Club setup and account isolation", async (t) => {
  const db = new PGlite({ extensions: { btree_gist } });
  const [manager, staff, alex, bea] = Array.from({ length: 4 }, () => randomUUID());
  async function rpc<T>(user: string, fn: string, args: unknown[]) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await db.exec(user ? "set role authenticated" : "set role anon");
    try {
      return (
        await db.query<{ result: T }>(
          "select public." + fn + "(" + args.map((_, i) => "$" + (i + 1)).join(",") + ") as result",
          args,
        )
      ).rows[0].result;
    } finally {
      await db.exec("reset role");
    }
  }
  const read = <V extends View>(id: string, v: V, period?: string) =>
    rpc<Responses[V]>(id, "club_screen", [v, period ?? null]);
  const act = (id: string, v: View, action: string, payload: object = {}) =>
    rpc(id, "club_action", [v, action, JSON.stringify(payload)]);
  const today = localDate(),
    day = addDays(today, 2);
  try {
    await migrateVenue(db);
    // The lesson and rewards fixtures need private courts at 9 AM even on weekends.
    await db.exec("update public.venue_settings set open_play_enabled=false");
    for (const id of [manager, staff, alex, bea])
      await db.query("insert into auth.users(id,email_confirmed_at) values ($1,now())", [id]);
    await db.query("insert into public.staff_members(user_id,role) values($1,'manager'),($2,'cashier')", [
      manager,
      staff,
    ]);
    await db.query(
      "insert into public.player_profiles(user_id,nickname,skill_level) values ($1,'Alex','beginner'),($2,'Bea','advanced')",
      [alex, bea],
    );
    await assert.rejects(read("", "events"), /permission denied/);
    await assert.rejects(act(staff, "events", "create"), /Manager/);
    for (const format of ["round_robin", "league", "elimination"])
      await t.test(format + " handles 5 teams", async () => {
        await act(manager, "events", "create", { name: format, format, starts: day, capacity: 5 });
        const current = async () => (await read(alex, "events")).events.find((e) => e.format === format)!;
        const event = (await current()).id;
        await act(alex, "events", "join", { event, name: "Aces" });
        await assert.rejects(act(alex, "events", "join", { event, name: "Again" }));
        for (let i = 0; i < 4; i++) await act(manager, "events", "add", { event, name: "Club " + i });
        await assert.rejects(act(bea, "events", "join", { event, name: "Sixth" }), /full/);
        await act(manager, "events", "start", { event });
        const draw = await current();
        if (format !== "elimination")
          assert.equal(new Set(draw.games.map((g) => [g.a, g.b].sort().join())).size, 10);
        for (let i = 0; i < 12; i++) {
          const fixture = (await current()).games.find((g) => g.b && g.score_a === null)?.id;
          if (!fixture) break;
          const payload = { event, fixture, a: 11, b: 6 };
          await assert.rejects(act(alex, "events", "score", payload), /staff/);
          await act(manager, "events", "score", payload);
          await assert.rejects(act(manager, "events", "score", payload));
        }
        const result = await current();
        assert.equal(result.state, "final");
        assert.equal(result.games.filter((g) => g.b).length, format === "elimination" ? 4 : 10);
        assert.ok(standings(result)[0].wins);
        assert.equal(JSON.stringify(result).includes(alex), false);
      });
    await t.test("discovery requires mutual visibility and blocks invitations", async () => {
      const unverified = randomUUID();
      await db.query("insert into auth.users(id) values ($1)", [unverified]);
      await assert.rejects(act(unverified, "partners", "show"), /Verify your email/);
      await act(alex, "partners", "show");
      assert.deepEqual((await read(bea, "partners")).people, []);
      await act(bea, "partners", "show");
      const person = (await read(alex, "partners")).people[0];
      assert.notEqual(person.id, bea);
      await act(alex, "partners", "invite", { id: person.id, day });
      const id = (await read(bea, "partners")).people[0].invite!.id;
      await assert.rejects(act(alex, "partners", "accept", { id }));
      await act(bea, "partners", "accept", { id });
      assert.equal((await read(alex, "partners")).people[0].invite?.state, "accepted");
      await act(alex, "partners", "block", { id: person.id });
      assert.equal((await read(bea, "partners")).people.length, 0);
      await act(alex, "partners", "hide");
      assert.equal((await read(alex, "partners")).visible, false);
    });
    await t.test("card and Wrapped only count the account's scored games", async () => {
      assert.equal((await read(alex, "player")).played, 0);
      const sid = randomUUID(),
        ids = Array.from({ length: 4 }, () => randomUUID());
      await db.query(
        "insert into private.paddle_stack_sessions(id,play_date,start_hour,end_hour) values($1,$2,0,24)",
        [sid, today],
      );
      await db.query(
        "insert into private.paddle_stack_courts(session_id,court_id,name) values($1,1,'Court 1')",
        [sid],
      );
      for (const [index, id] of ids.entries())
        await db.query(
          "insert into private.paddle_stack_players(id,session_id,name,user_id) values($1,$2,$3,$4)",
          [id, sid, "Player " + index, index ? null : alex],
        );
      await db.query(
        "insert into private.paddle_stack_games(session_id,court_id,players,points,started_at,finished_at) values($1,1,$2,'{1,1,2}',now()-interval '15 minute',now())",
        [sid, ids],
      );
      assert.equal((await read(alex, "player")).rating, 1011);
      const wrap = await read(alex, "wrapped", today.slice(0, 7));
      assert.equal(wrap.minutes, 15);
      assert.equal(wrap.partner, "Player 1");
      assert.equal((await read(bea, "wrapped", today.slice(0, 4))).played, 0);
      assert.equal((await read(alex, "wrapped", "2001")).played, 0);
    });
    const reserve = async (date: string, ref: string, court = 1) => {
      const id = randomUUID();
      await db.query(
        `insert into public.bookings(id,user_id,reference,court_id,booking_date,start_hour,duration,total_amount,status,
        customer_name,customer_phone,paid_amount,payment_reference) values($1,$2,$3,$5,$4,9,2,400,'confirmed','Alex','09171234567',400,replace($3,'-',''))`,
        [id, alex, ref, date, court],
      );
      return id;
    };
    await t.test("lesson availability, ownership and automatic cancellation", async () => {
      const booking = await reserve(day, "AP-TESTCOACH");
      const args = { name: "Coach Kim", day, start: 9.5, end: 11, fee: 25000 };
      await assert.rejects(act(manager, "coaching", "publish", { ...args, end: 10 }), /end time/);
      await act(manager, "coaching", "publish", args);
      await assert.rejects(act(manager, "coaching", "publish", { ...args, start: 9 }), /already/);
      const id = (await read(alex, "coaching")).lessons[0].id;
      await assert.rejects(act(bea, "coaching", "reserve", { id, booking, fee: 25000 }));
      await act(alex, "coaching", "reserve", { id, booking, fee: 25000 });
      assert.equal((await read(bea, "coaching")).lessons.length, 0);
      const concurrent = await reserve(day, "AP-COACHALT", 2);
      await act(manager, "coaching", "publish", { ...args, name: "Coach Lee" });
      const other = (await read(bea, "coaching")).lessons[0];
      await assert.rejects(
        act(alex, "coaching", "reserve", { id: other.id, booking: concurrent, fee: 25000 }),
        /already have a lesson/,
      );
      await db.query("update public.bookings set status='cancelled' where id=$1", [booking]);
      assert.equal((await read(bea, "coaching")).lessons.find((l) => l.id === id)?.booking, null);
      await act(alex, "coaching", "reserve", { id: other.id, booking: concurrent, fee: 25000 });
    });
    await t.test("points are earned after play and a claim can only be collected once", async () => {
      await reserve(addDays(today, -2), "AP-TESTPERK");
      await act(manager, "rewards", "publish", { name: "Rental", cost: 3 });
      const rewards = await read(alex, "rewards");
      assert.equal(rewards.wallet.balance, 4);
      const id = rewards.rewards[0].id;
      await assert.rejects(act(bea, "rewards", "claim", { id }), /enough/);
      await act(alex, "rewards", "claim", { id });
      const claim = (await read(alex, "rewards")).claims[0];
      assert.equal((await read(staff, "rewards")).claims[0].code, null);
      await assert.rejects(act(staff, "rewards", "deliver", { id: claim.id, code: "bad" }));
      await act(staff, "rewards", "deliver", claim);
      await assert.rejects(act(staff, "rewards", "deliver", claim));
      assert.equal((await read(alex, "rewards")).wallet.balance, 1);
    });
    await t.test("pickup rewards follow the register payment and refund", async () => {
      const product = await rpc<string>(manager, "pos_save_product", [
        JSON.stringify({
          name: "Club Ball",
          sku: "CLUB-BALL",
          category: "Equipment",
          price_cents: 14800,
          cost_cents: 4000,
          reorder_level: 2,
          active: true,
        }),
      ]);
      await rpc(manager, "pos_adjust_stock", [product, 2, "Pickup stock"]);
      const key = randomUUID();
      await rpc(bea, "place_counter_order", [key, product, 2, 14800, "Bea Pickup"]);
      assert.equal((await read(bea, "rewards")).wallet.earned, 0);
      const shift = await rpc(manager, "pos_open_shift", [0]);
      const sale = await rpc<{ id: string }>(manager, "complete_counter_order", [
        key,
        "cash",
        "",
        30000,
        true,
      ]);
      assert.equal((await read(bea, "rewards")).wallet.earned, 2);
      await act(manager, "rewards", "publish", { name: "Free drink", cost: 2 });
      await act(bea, "rewards", "claim", { id: (await read(bea, "rewards")).rewards[0].id });
      const claim = (await read(bea, "rewards")).claims[0];
      await rpc(manager, "pos_refund", [sale.id, "cash", "Returned to register", true]);
      assert.equal((await read(bea, "rewards")).wallet.earned, 0);
      await assert.rejects(act(staff, "rewards", "deliver", claim), /refund/);
      await act(bea, "rewards", "cancel", { id: claim.id });
      assert.equal((await read(bea, "rewards")).wallet.balance, 0);
      await rpc(manager, "pos_close_shift", [shift, 0]);
    });
  } finally {
    await db.close();
  }
});
