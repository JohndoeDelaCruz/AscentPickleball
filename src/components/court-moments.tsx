"use client";

import { CardParticles } from "./card-particles";
import { useEffect, useRef, useState } from "react";
import { useAchievementRefresh } from "./club/achievement-events";
import { Trophy } from "lucide-react";
import type { StackBoard, StackGame, StackPlayer } from "@/lib/paddle-stack";
import { estimateWait, type Insights } from "@/lib/play-insights";
import { createClient } from "@/lib/supabase/client";
import css from "./court-moments.module.css";

export function Elapsed({start,end}:{start?:string;end?:string|null}) {
  const [now,setNow]=useState<number>();
  useEffect(()=>{
    if(!start || end)return;
    const tick=()=>{if(!document.hidden)setNow(Date.now());};
    tick();
    const id=setInterval(tick,1000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearInterval(id);document.removeEventListener("visibilitychange",tick);};
  },[start,end]);
  if(!start || !(end || now))return null;
  const seconds=Math.max(0,Math.floor(((end?Date.parse(end):now!)-Date.parse(start))/1000));
  return <span className={css.clock} aria-label="Game duration"> · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</span>;
}

export function GameWin({game}:{game:StackGame|null}) {
  const lastLive=useRef<string|null>(null);
  const [win,setWin]=useState<string|null>(null);
  const id=game?.id, finished=game?.finished_at;
  useEffect(()=>{
    if(id && finished && lastLive.current===id) {
      lastLive.current=null;
      setWin(id);
      const timeout=setTimeout(()=>setWin(null),4000);
      return ()=>clearTimeout(timeout);
    }
    lastLive.current=finished?null:id??null;
    setWin(null);
  },[id,finished]);
  if(!game || !finished || win!==id || game.team_a===game.team_b)return null;
  const side=game.team_a>game.team_b?0:2;
  return <div className={css.win} role="status">
    <CardParticles />
    <Trophy size={34}/><strong>{game.players.slice(side,side+2).join(" & ")} win!</strong>
    <span>{Math.max(game.team_a,game.team_b)} – {Math.min(game.team_a,game.team_b)}</span>
  </div>;
}

export function QueueFace({player,src,position}:{player:Pick<StackPlayer,"name">;src?:string;position?:number}) {
  const initials=player.name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]).join("").toUpperCase();
  return <span className={css.face}>
    {src?<img alt="" src={src} width={34} height={34} draggable={false}/>:<span aria-hidden="true">{initials}</span>}
    {position && <b>{position}</b>}
  </span>;
}

export function Wait({board,id}:{board:StackBoard;id:string}) {
  const minutes=estimateWait(board,id,Date.now());
  return minutes===null?null:<span className={css.wait} title="Estimate based on court availability and recent games. Assumes 15 minutes until results are available.">
    {minutes ? "Est. "+minutes+" min" : "Court ready"}
  </span>;
}

export function usePersonalSession(board:StackBoard|null) {
  const [mine,setMine]=useState<{session:string;data:Insights}>();
  const refresh = useAchievementRefresh();
  const session=board?.id;
  // Public boards omit the staff game log. Standings change when games finish.
  const key=board?.rankings?.players.reduce((sum,p)=>sum+p.played,0) ?? board?.results[0]?.id;
  const count=board?.checked_in;
  const status=board?.status;
  useEffect(()=>{
    if(!session)return;
    const controller=new AbortController();
    const db=createClient();
    void db.auth.getSession().then(async ({data:auth})=>{
      if(!auth.session || controller.signal.aborted)return;
      const {data,error}=await db.rpc("my_play_insights",{p_session:session}).abortSignal(controller.signal);
      if(!error && data && !controller.signal.aborted)setMine({session,data});
    });
    return ()=>controller.abort();
  },[session,key,count,status]);
  const games = mine?.session === session ? mine?.data.games.length : undefined;
  const previous = useRef<{session:string; games:number; status:StackBoard["status"]} | null>(null);
  useEffect(()=>{
    if(!session || !status || games===undefined)return;
    const before=previous.current;
    if(before?.session===session && (games>before.games || (status==="closed" && before.status!=="closed")))refresh?.();
    previous.current={session,games,status};
  },[session,status,games,refresh]);
  return session && mine?.session===session?mine.data:undefined;
}
