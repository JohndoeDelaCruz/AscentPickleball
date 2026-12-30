"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight, Ban, CalendarCheck, Check, ChevronRight, CircleCheck,
  Clock3, LockKeyhole, Pencil, Radio, Target, Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, formatHour } from "@/lib/booking";
import { activeCourts } from "@/lib/courts";
import { peso, reportFor, type PosData } from "@/lib/pos";
import { reservationsForDateHref } from "@/lib/workspace";
import { dayCourts, heatRows, type DayInsights } from "@/lib/staff-insights";
import css from "./staff-pulse.module.css";

const statusIcons: Record<string, typeof Clock3> = {
  "Match live": Radio,
  "Open play": Users,
  Available: Check,
  Reserved: CalendarCheck,
  Closed: LockKeyhole,
  Blocked: Ban,
};

function Court({court}: {court: ReturnType<typeof dayCourts>[number]}) {
  const {id, name, status, reserved, total} = court;
  const Icon = statusIcons[status] ?? Clock3;
  const aerial = id === 2;
  return <li className={css.court}>
    <Image src={aerial ? "/ascent-courts-hero.png" : "/ascent-courts-panorama.jpg"}
      alt="" fill sizes="(max-width: 600px) 75vw, 480px"
      className={aerial ? css.aerial : css.panorama} />
    <span className={css.status} data-status={status}>
      <Icon size={13} strokeWidth={2.4} aria-hidden="true" />{status}
    </span>
    <div className={css.caption}>
      <strong>{name}</strong>
      {total > 0 ? <div className={css.usage}>
        <span>{reserved} / {total} hr<span className={css.booked}> booked</span></span>
        <b>{Math.round(reserved / total * 100)}%</b>
      </div> : <div className={css.usage}>No private hours</div>}
    </div>
  </li>;
}

function Heatmap({date,stats}:{date:string;stats:DayInsights}) {
  const rows=heatRows(date,stats.hours);
  const [day,setDay]=useState(date);
  const [start,setStart]=useState(8);
  const [hour,setHour]=useState<number>();
  const peak=Math.max(1,...rows.flatMap(row=>row.values));
  const selected=rows.find(row=>row.day===day)??rows[6];
  const value=hour===undefined?selected.values.reduce((sum,v)=>sum+v,0):selected.values[hour];
  return <section className={css.box}>
    <header><h2>Collections by hour</h2><small>Last 7 days · PHT</small></header>
    <div className={css.windows} role="group" aria-label="Hours shown">
      {[0,8,16].map((n,index)=><button type="button" key={n} aria-pressed={start===n}
        onClick={()=>{setStart(n);setHour(undefined);}}>{["12 AM–8 AM","8 AM–4 PM","4 PM–12 AM"][index]}</button>)}
    </div>
    <div className={css.scroll} role="region" aria-label="Hourly heatmap">
      <div className={css.matrix}>
        <div className={css.axis}>{Array.from({length:8},(_,i)=><span key={i}>{(start+i)%12||12}{start+i>=12?"p":"a"}</span>)}</div>
        {rows.map(row=><div key={row.day} className={css.row}>
          <button type="button" onClick={()=>{setDay(row.day);setHour(undefined);}}
            aria-pressed={row.day===day && hour===undefined}>{formatDate(row.day,{weekday:"short"})}</button>
          {row.values.slice(start,start+8).map((v,i)=>{
            const h=start+i;
            const label=formatDate(row.day,{month:"short",day:"numeric"})+" · "+formatHour(h)+" · "+peso(v);
            return <button type="button" key={h} title={label} aria-label={label} aria-pressed={day===row.day && hour===h}
              data-level={v<0?-1:Math.ceil(4*v/peak)} onClick={()=>{setDay(row.day);setHour(h);}}/>;
          })}
        </div>)}
      </div>
    </div>
    <div className={css.legend}><span>Net refund</span><span>₱0</span><span>Low</span><span>High</span></div>
    <footer aria-live="polite"><span>{formatDate(day,{month:"short",day:"numeric"})} · {hour===undefined?"All day":formatHour(hour)}</span>
      <strong>{peso(value)}</strong></footer>
  </section>;
}

function Goal({date,data,stats,onSave}:{date:string;data:PosData;stats:DayInsights;onSave:(amount:number)=>void}) {
  const [editing,edit]=useState(false);
  const [saving,save]=useState(false);
  const [error,fail]=useState(false);
  const {net}=reportFor(data,date);
  const percent=stats.target ? Math.round(100*net/stats.target) : null;
  const delta=stats.month-stats.prior;
  return <section className={css.box}>
    <header><h2><Target size={19}/> Daily target</h2>
      {["manager","owner"].includes(data.role) && !editing && <button type="button" onClick={()=>edit(true)}>
        <Pencil size={14}/> {stats.target?"Edit":"Set target"}</button>}</header>
    {editing ? <form className={css.editor} onSubmit={async e=>{
      e.preventDefault();
      if(saving)return;
      const cents=Math.round(Number(new FormData(e.currentTarget).get("goal"))*100);
      save(true);
      const result=await createClient().rpc("set_collection_goal",{p_cents:cents});
      save(false);fail(!!result.error);
      if(!result.error){onSave(cents);edit(false);}
    }}>
      <label>Daily net collections (₱)<input name="goal" type="number" min="0" max="100000000" step=".01"
        required defaultValue={(stats.target??0)/100}/></label>
      <small>Applies to every day. Enter 0 to clear.</small>
      <div><button type="submit" disabled={saving}>Save</button>
        <button type="button" disabled={saving} onClick={()=>{edit(false);fail(false);}}>Cancel</button></div>
      {error && <span role="alert">Couldn’t save. Try again.</span>}
    </form>:<>
      <div className={css.amount}>{peso(net)} {percent!==null && <b>{percent}%</b>}</div>
      {stats.target ? <><progress aria-label="Daily net collections" value={Math.max(0,net)} max={stats.target}/>
        <small>of {peso(stats.target)} in net collections</small></> : <small>No daily target set</small>}
    </>}
    <div className={css.comparison}>
      <strong>Month to date</strong><b>{peso(stats.month)}</b>
      <small>Through {formatDate(date,{month:"short",day:"numeric"})} · {delta===0?"Even":peso(Math.abs(delta))+(delta<0?" down":" up")} vs. the same period last month ({peso(stats.prior)})</small>
    </div>
  </section>;
}

export function StaffPulse({data,date,today,calendar,pending,stock,onPayments,onInventory}:{
  data:PosData; date:string; today:string; calendar:string; pending:number; stock:number;
  onPayments:()=>void; onInventory:()=>void;
}) {
  const [stats,setStats]=useState<DayInsights>();
  const [time,setTime]=useState<number>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!data.ready)return;
    const controller=new AbortController();
    void createClient().rpc("staff_day_insights",{p_date:date}).abortSignal(controller.signal)
      .then(({data:result,error})=>{
        if(controller.signal.aborted)return;
        if(error || !result?.hours){setError(true);setStats(undefined);}
        else {
          const local = new Date(Date.now()+8*3600000);
          setTime(local.getUTCHours() + (local.getUTCMinutes() >= 30 ? 0.5 : 0));
          setStats(result);
          setError(false);
        }
      });
    return ()=>controller.abort();
  },[data,date]);
  if(!data.ready)return null;
  const hour=date===today?time??null:null;
  const courts=stats?dayCourts(data,stats,date,hour):[];
  const names=activeCourts(data.courts);
  const bookings=data.bookings.filter(b=>b.booking_date===date && b.status==="confirmed" &&
    (hour===null || b.start_hour>hour)).sort((a,b)=>a.start_hour-b.start_hour || a.customer_name.localeCompare(b.customer_name));
  const balances=data.bookings.filter(b=>b.booking_date===date && b.status==="confirmed" && b.total_amount>b.paid_amount);
  const caughtUp = !pending && !stock && !balances.length && data.paymentReviews;
  return <>
    <div className={css.split}>
      <section className={css.box}>
        <header><h2>{date===today?"Courts now":"Court utilization"}</h2><Link href={calendar}>Calendar <ArrowUpRight size={15}/></Link></header>
        {!error && !stats && <small role="status">Reading court status…</small>}
        {error && <small role="status">Court and collection insights unavailable. Refresh to retry.</small>}
        {stats && (courts.length ? <>
          <ul className={css.courts}>
            {courts.map(court => <Court key={court.id} court={court} />)}
          </ul>
          <small>Confirmed private hours booked. Blocks excluded.</small>
        </> : <p>No active courts.</p>)}
        <div className={css.todo}>
          <strong>Needs attention</strong>
          {caughtUp && <span><CircleCheck size={16} aria-hidden="true" />All caught up</span>}
          {pending>0 && <button onClick={onPayments}>{pending} payment {pending===1?"review":"reviews"} <ChevronRight size={16}/></button>}
          {stock>0 && <button onClick={onInventory}>{stock} low-stock {stock===1?"item":"items"} <ChevronRight size={16}/></button>}
          {balances.length>0 && <Link href={reservationsForDateHref(date,balances.length===1?balances[0].reference:undefined)}>{balances.length} unpaid {balances.length===1?"balance":"balances"} <ChevronRight size={16}/></Link>}
          {!data.paymentReviews && <small>Payment reviews unavailable.</small>}
        </div>
      </section>
      <section className={css.box}>
        <header><h2>{date===today?"Coming up":"Confirmed bookings"}</h2><small>{bookings.length} {bookings.length===1?"reservation":"reservations"}</small></header>
        {bookings.length===0 && <p>No upcoming reservations for this date.</p>}
        <div className={css.agenda}>
          {bookings.map(b=><Link href={reservationsForDateHref(date,b.reference)} key={b.id}>
            <time>{formatHour(b.start_hour)}</time>
            <span><strong>{b.customer_name}</strong><small>{b.booking_type==="court"?names.find(c=>c.id===b.court_id)?.name??"Court "+b.court_id:"Open play"} · {b.duration} hr</small></span>
            <ChevronRight size={17}/>
          </Link>)}
        </div>
      </section>
    </div>
    {stats && <div className={css.analytics}>
      <Goal data={data} date={date} stats={stats} onSave={target=>setStats({...stats,target})}/>
      <Heatmap stats={stats} date={date}/>
    </div>}
  </>;
}
