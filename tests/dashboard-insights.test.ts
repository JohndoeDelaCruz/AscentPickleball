import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { migrateVenue } from "./migrate-venue";
import { courtOptions, availabilityStrip, type BusyWindow } from "../src/lib/court-finder";
import { dayCourts, heatRows, type DayInsights } from "../src/lib/staff-insights";
import { estimateWait, sessionTotals, type Insights } from "../src/lib/play-insights";
import type { StackBoard } from "../src/lib/paddle-stack";
import { defaultVenue } from "../src/lib/types";
import type { PosData } from "../src/lib/pos";

const slot = { id:"one",start:14,end:21,days:[1,2,3,4,5,6,7],court_ids:[1],kind:"court" as const,rate:200,capacity:4 };
const venue = {...defaultVenue,schedule_config:{weekly:[slot,
  {...slot,id:"two",court_ids:[2],end:16},
  {...slot,id:"play",court_ids:[2],start:16,kind:"open_play" as const}
],overrides:[]}};

test("shorter alternatives and day counts respect per-court gaps, holds, and elapsed hours",()=>{
  const date="2027-01-02",now=new Date(date+"T13:00:00+08:00");
  const slots=[{court_id:1,start_hour:14,duration:1,status:"awaiting_payment" as const}];
  const options=courtOptions(venue,date,slots,7,now);
  assert.equal(options[0].duration,6);
  assert.equal(options[0].total,1200);
  assert.equal(options.find(c=>c.court===2)?.duration,2);
  const strip=availabilityStrip(venue,{today:date,days:{[date]:slots}},7,now);
  assert.equal(Object.keys(strip).length,31);
  assert.equal(strip[date],0);
  assert.equal(strip["2027-01-03"],1);
  assert.equal(courtOptions(venue,date,[],7,new Date(date+"T21:00:00+08:00")).length,0);
});

test("half-hour openings include the last full hour and respect adjacent reservations", () => {
  const date = "2027-01-02";
  const now = new Date(date + "T14:05:00+08:00");
  const slots = [{ court_id: 1, start_hour: 16, duration: 3.5, status: "confirmed" as const }];
  const options = courtOptions(venue, date, slots, 1.5, now).filter(item => item.court === 1);
  assert.deepEqual(options.map(item => [item.hour, item.duration, item.total]),
    [[14.5, 1.5, 300], [19.5, 1.5, 300], [15, 1, 200], [20, 1, 200]]);
  const data = { bookings: [{ ...slots[0], booking_type: "court", booking_date: date }] } as PosData;
  const stats = { schedule: [slot], playing: [] } as unknown as DayInsights;
  const [row] = dayCourts(data, stats, date, 19.5);
  assert.deepEqual([row.reserved, row.total, row.status], [3.5, 7, "Available"]);
});

test("utilization excludes blocked time and holds, and the heatmap preserves refunds",()=>{
  const date="2027-01-02";
  const data={bookings:["confirmed","blocked","awaiting_payment"].map((status,i)=>({
    booking_type:"court",booking_date:date,status,court_id:1,start_hour:14+i,duration:1
  }))} as PosData;
  const stats={schedule:[slot],playing:[]} as unknown as DayInsights;
  const [row]=dayCourts(data,stats,date,16);
  assert.equal(row.status,"On hold");
  assert.deepEqual([row.reserved,row.total],[1,6]);
  assert.equal(heatRows(date,[{day:date,hour:23,net:-5600}])[6].values[23],-5600);
});

test("wait estimates use the next four and actual match lengths, and omit an uncertain shuffle",()=>{
  const now=Date.now();
  const board={status:"playing",next_players:["1","2","3","5"],waiting:Array.from({length:8},(_,i)=>({id:String(i+1)})),
    courts:[{active:true,game:{started_at:new Date(now-120000).toISOString()}}],
    results:[{started_at:new Date(now-600000).toISOString(),finished_at:new Date(now).toISOString()}]
  } as unknown as StackBoard;
  assert.equal(estimateWait(board,"5",now),8);
  assert.equal(estimateWait(board,"4",now),18);
  assert.equal(estimateWait({...board,opening_shuffle_pending:true},"5",now),null);
});

test("insights keep individual accounts separate, allow staff reports and restrict goal changes",async()=>{
  const db=new PGlite({extensions:{btree_gist}});
  const manager=randomUUID(),cashier=randomUUID(),player=randomUUID(),session=randomUUID();
  const players=Array.from({length:4},()=>randomUUID());
  async function run<T>(id:string,sql:string,params:unknown[]=[]){
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec(id?"set role authenticated":"set role anon");
    try{return (await db.query<{result:T}>("select public."+sql+" as result",params)).rows[0].result;}
    finally{await db.exec("reset role");}
  }
  try{
    await migrateVenue(db);
    await db.query("insert into auth.users(id) values ($1),($2),($3)",[manager,cashier,player]);
    await db.query("insert into public.staff_members(user_id,role) values ($1,'manager'),($2,'cashier')",[manager,cashier]);
    const busy=await run<BusyWindow>("","court_busy_window()");
    assert.match(busy.today,/^\d{4}-\d\d-\d\d$/);
    await assert.rejects(run(player,"staff_day_insights(current_date)"),/staff/);
    await assert.rejects(run(cashier,"set_collection_goal(10000)"),/Manager/);
    await run(manager,"set_collection_goal(10000)");
    const stats=await run<DayInsights>(cashier,"staff_day_insights(current_date-10)");
    assert.equal(stats.target,10000);
    assert.ok(Array.isArray(stats.hours));
    await db.query("insert into private.paddle_stack_sessions(id,play_date,start_hour,end_hour) values($1,current_date,0,24)",[session]);
    await db.query("insert into private.paddle_stack_courts(session_id,court_id,name) values($1,1,'Court 1')",[session]);
    for(const [i,id] of players.entries())await db.query(
      "insert into private.paddle_stack_players(id,session_id,name,user_id) values($1,$2,$3,$4)",
      [id,session,["Ari","Bo","Cam","Dee"][i],i===0?player:null]);
    await db.query(`insert into private.paddle_stack_games(session_id,court_id,players,points,started_at,finished_at)
      values($1,1,$2,'{1,2,1}',now()-interval '10 minutes',now())`,[session,players]);
    const personal=await run<Insights>(player,"my_play_insights($1)",[session]);
    assert.equal(personal.player,players[0]);
    assert.equal(personal.people.filter(p=>p.opponent).length,2);
    assert.equal(personal.people.find(p=>!p.opponent)?.name,"Bo");
    assert.deepEqual(sessionTotals(personal.games),{wins:1,losses:0,best:1,points:2});
    assert.equal((await run<Insights>(player,"my_play_insights()")).months[0].wins,1);
    assert.equal((await run<Insights>(cashier,"my_play_insights($1)",[session])).games.length,0);
    await assert.rejects(run("","my_play_insights()"),/permission denied/);
    const game=await db.query<{started:string}>("select private.paddle_stack_game_view(g)->>'started_at' as started from private.paddle_stack_games g");
    assert.ok(game.rows[0].started);
  } finally {await db.close();}
});
