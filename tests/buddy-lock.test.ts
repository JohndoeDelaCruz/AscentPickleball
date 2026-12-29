import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { migrateVenue } from "./migrate-venue";
import type { StackBoard } from "../src/lib/paddle-stack";

test("Buddy Lock is session-scoped, permissioned and enforced through the entire game lifecycle", async () => {
  const db = new PGlite({ extensions: { btree_gist } });
  const manager = randomUUID(), cashier = randomUUID(), customer = randomUUID();
  async function rpc<T>(user: string, name: string, args: unknown[]) {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await db.exec(user ? "set role authenticated" : "set role anon");
    try {
      const params = args.map((_, i) => "$" + (i + 1)).join(",");
      return (await db.query<{ result: T }>(`select public.${name}(${params}) as result`, args)).rows[0].result;
    } finally { await db.exec("reset role"); }
  }

  try {
    await migrateVenue(db);
    await db.query("insert into auth.users(id,email) values ($1,'manager@example.test'),($2,'cashier@example.test'),($3,'player@example.test')", [manager, cashier, customer]);
    await db.query("insert into public.staff_members(user_id,role) values ($1,'manager'),($2,'cashier')", [manager,cashier]);
    await db.query("update public.venue_settings set schedule_config=$1", [JSON.stringify({
      weekly: [{ id: "play", days: [1,2,3,4,5,6,7], start: 0, end: 24, kind: "open_play", rate: 100, capacity: 24 }],
      overrides: [],
    })]);
    const session = await rpc<string>(manager, "paddle_stack_open", [0,24]);
    const names = ["Ari", "Bo", "Cam", "Dee", "Ellis", "Fran", "Gio", "Hana"];
    const ids = names.map(() => randomUUID());
    const [a,b,c,d,e,f,g,h] = ids;
    const manage = (action: string, player: string) => rpc(cashier, "paddle_stack_manage", [session,action,null,player]);
    const board = (actor: string = manager) => rpc<StackBoard>(actor, "get_paddle_stack", [session,null,true]);
    const call = (action: string, lineup: string[]) => rpc(manager, "paddle_stack_manage", [session,action,1,null,null,lineup]);
    const buddy = (action: string, first: string, second: string) => rpc(manager, "paddle_stack_buddy_lock", [session,action,first,second]);
    const configure = (limit: number | null, expected: number | null, user: string = manager) =>
      rpc(user, "paddle_stack_buddy_lock", [session,"configure",null,null,limit,expected]);
    const waiting = async () => (await board()).waiting.map(p => p.id);
    for (const [i,id] of ids.entries()) {
      await rpc(cashier, "paddle_stack_manage", [session,"check_in",null,id,names[i]]);
    }

    assert.equal((await board()).buddy_limit,0);
    await assert.rejects(configure(null,0,""), /permission denied/);
    for (const actor of [cashier,customer]) await assert.rejects(configure(1,0,actor), /Manager or owner/);
    await assert.rejects(buddy("lock",a,b), /Turn on/);
    await configure(1,0);
    await assert.rejects(configure(2,0), /settings changed/);
    await assert.rejects(buddy("lock",a,a), /different players/);
    await assert.rejects(buddy("lock",a,randomUUID()), /unpaired/);
    await buddy("lock",a,e);
    assert.deepEqual(await waiting(),[b,c,d,a,e,f,g,h]);
    await assert.rejects(buddy("lock",b,c), /limit/);
    await assert.rejects(configure(0,1), /Unlock pairs/);
    await configure(null,1);
    await assert.rejects(buddy("lock",a,c), /unpaired/);
    await assert.rejects(buddy("unlock",a,c), /current pair/);
    const publicBoard = await board("");
    assert.equal(publicBoard.waiting.find(player => player.id===a)?.buddy_id,e);
    assert.equal(publicBoard.buddy_pairs,undefined);
    assert.equal(publicBoard.buddy_limit,undefined);
    assert.deepEqual(publicBoard.next_players,[b,c,d,f]);
    await assert.rejects(rpc(manager,"paddle_stack_move_player",[session,a,"waiting","waiting",b,await waiting()]), /Unlock the pair/);
    await manage("pause",a);
    assert.deepEqual(new Set((await board()).resting.map(p => p.id)),new Set([a,e]));
    await manage("rejoin",e);
    assert.deepEqual(new Set((await waiting()).slice(-2)),new Set([a,e]));
    await buddy("unlock",a,e);
    await buddy("lock",a,e);
    await buddy("lock",b,c);
    await buddy("lock",f,g);
    await buddy("lock",d,h);
    await assert.rejects(call("call_custom",[a,b,e,c]), /teammates/);
    await assert.rejects(call("call_selected",[a,b,c,d]), /both buddies/);
    await assert.rejects(call("call_custom",[a,b,c,d]), /both buddies|teammates/);
    const auto = async () => call("call",(await board()).next_players!);
    await auto();
    const opening = (await board()).courts[0].game!;
    assert.deepEqual(new Set(opening.buddy_teams),new Set(["a","b"]));
    const pairs = (await board()).buddy_pairs!;
    const onCourt = pairs.filter(pair => pair.state==="playing");
    assert.equal(onCourt.length,2);
    for (const pair of onCourt) {
      const index = opening.players.indexOf(pair.first.name);
      assert.equal(opening.players[index ^ 1],pair.second.name);
    }
    await assert.rejects(buddy("unlock",onCourt[0].first.id,onCourt[0].second.id), /between games/);
    await rpc(manager,"paddle_stack_score",[session,opening.id,0,"cancel"]);
    assert.equal((await board()).buddy_pairs?.length,4);
    await call("call_custom",[a,e,c,b]);
    const game = (await board()).courts[0].game!;
    assert.deepEqual(game.players,["Ari","Ellis","Cam","Bo"]);
    await rpc(manager,"paddle_stack_score",[session,game.id,0,"point_a"]);
    await rpc(manager,"paddle_stack_score",[session,game.id,1,"finish"]);
    const after = await board();
    assert.equal(after.rankings?.players.filter(p => p.wins===1).length,2);
    assert.equal(after.buddy_pairs?.length,4);
    assert.deepEqual(new Set(after.next_players),new Set([d,f,g,h]));
    await manage("leave",a);
    assert.equal((await board()).buddy_pairs?.length,3);
    assert.equal((await board()).waiting.find(p=>p.id===e)?.buddy_id,undefined);
    // One locked team against two singles, with the pair selected out of order.
    await buddy("unlock",b,c);
    await buddy("unlock",d,h);
    await call("call_selected",[f,b,g,c]);
    const selected = (await board("")).courts[0].game!;
    assert.deepEqual(selected.players,["Fran","Gio","Bo","Cam"]);
    assert.deepEqual(selected.buddy_teams,["a"]);
    await rpc(cashier,"paddle_stack_score",[session,selected.id,0,"cancel"]);
    await configure(1,null);
    await assert.rejects(configure(0,1), /Unlock pairs/);
    await rpc(manager,"paddle_stack_manage",[session,"close"]);
    await assert.rejects(buddy("lock",b,c), /closed/);
    const closed = await board();
    await rpc(manager,"paddle_stack_reopen",[session,closed.reopen_closed_at]);
    assert.deepEqual((await board()).buddy_pairs,[]);
    await configure(0,1);
    assert.equal((await board()).buddy_limit,0);
  } finally { await db.close(); }
});
