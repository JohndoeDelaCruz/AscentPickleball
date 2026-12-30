"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarSearch } from "lucide-react";
import { formatDate, formatHour, money } from "@/lib/booking";
import { availabilityStrip, type BusyWindow, type CourtOption } from "@/lib/court-finder";
import { createClient } from "@/lib/supabase/client";
import type { VenueSettings } from "@/lib/types";
import styles from "./court-finder.module.css";

export function useCourtFinder(enabled: boolean, venue: VenueSettings, date: string, today: string,
  available: number | undefined, duration: number, now: Date, revision: number) {
  const [busy,setBusy] = useState<BusyWindow>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const read = async () => {
      if (document.hidden) return;
      const {data,error} = await createClient().rpc("court_busy_window").abortSignal(controller.signal);
      if (!controller.signal.aborted) setBusy(!error && data?.today === today ? data : undefined);
    };
    void read();
    const timer = setInterval(read,120000);
    document.addEventListener("visibilitychange",read);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange",read);
    };
  },[enabled,today,revision]);
  const halfHour = Math.floor(now.getTime()/1_800_000);
  const counts = useMemo(() => busy && enabled
    ? availabilityStrip(venue,busy,duration,new Date(halfHour * 1_800_000)) : undefined,
    [busy,enabled,venue,duration,halfHour]);
  return counts && available !== undefined ? {...counts,[date]:available} : counts;
}

export function CourtAlternatives({date, duration, message, counts, options, choose, changeDate}:{
  date:string; duration:number; message:string; counts?:Record<string,number>; options:CourtOption[];
  choose:(option:CourtOption)=>void; changeDate:(date:string)=>void;
}) {
  const next = counts && Object.keys(counts).find(day => day>date && counts[day]>0);
  const closest = options.filter((option,index) => option.duration < duration &&
    options.findIndex(other => other.court === option.court) === index).slice(0,2);
  return <section className={styles.panel} aria-label="Other court times">
    <h3>No {duration}-hour slots on {formatDate(date,{month:"short",day:"numeric"})}</h3>
    <p>{message}</p>
    {closest.map(option => <button key={option.court} type="button" onClick={()=>choose(option)}>
      <span><strong>{option.name} · {option.duration} hr</strong>
      <small>{formatHour(option.hour)} – {formatHour(option.hour+option.duration)}</small></span>
      <b>{money(option.total)}</b><ArrowRight size={17}/>
    </button>)}
    {next ? <button type="button" className={styles.find} onClick={()=>changeDate(next)}>
      <CalendarSearch size={19}/><span>Next {duration}-hour opening · {formatDate(next,{weekday:"short",month:"short",day:"numeric"})}</span>
      <ArrowRight size={17}/></button> : counts && <p>No later {duration}-hour openings in the booking window.</p>}
  </section>;
}
