"use client";

import { bookingTime } from "@/lib/booking-time";
import { CardParticles } from "./card-particles";
import { useState, useRef, useEffect } from "react";
import { BadgeCheck, QrCode } from "lucide-react";
import { formatDate, formatHour } from "@/lib/booking";
import { Modal } from "./modal";
import css from "./player-progress.module.css";

type Pass = {id:string; plan:string; name:string; expires:string};
export function MemberPass({pass}:{pass:Pass}) {
  const [open,setOpen]=useState(false);
  const [failed,setFailed]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    if(!open)return;
    const target=canvas.current;
    let active=true;
    void import("qrcode").then(({toCanvas})=>{
      if(target && active) return toCanvas(target,location.origin+"/staff/memberships?view=reviewed&application="+pass.id,
        {width:220,margin:4,color:{dark:"#0c352aff",light:"#ffffffff"}});
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[open,pass.id]);
  return <>
    <button className={css.passButton} type="button" onClick={()=>{setFailed(false);setOpen(true);}}>
      <QrCode size={17}/> Member card
    </button>
    {open && <Modal icon={BadgeCheck} title="Membership card" onClose={()=>setOpen(false)}>
      <div className={css.pass}>
        <CardParticles variant="badge" />
        <span>Ascent Pickleball</span><h2>{pass.name}</h2><p>{pass.plan}</p>
        {failed ? <p role="alert">QR unavailable. Ask staff to look up your name.</p> :
          <canvas ref={canvas} role="img" aria-label="Staff membership lookup QR code"/>}
        <b>Expires {formatDate(pass.expires)}</b><small>Show this card to staff for verification.</small>
      </div>
    </Modal>}
  </>;
}

export function NextGame({date,hour,initialTime,fallback}:{date:string;hour:number;initialTime:number;fallback:string}) {
  const [now,setNow]=useState(initialTime);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),30000);
    return ()=>clearInterval(timer);
  },[]);
  const minutes=Math.ceil((bookingTime(date, hour)-now)/60000);
  if(minutes<=0)return <>Check your booking for court details.</>;
  const hours=Math.floor(minutes/60);
  const time=hours ? hours+"h "+minutes%60+"m" : minutes+" min";
  return <>{minutes<=60?"Paddle ready? ":minutes<=1440?"See you in ":""}{minutes<=1440 ?
    <b>{minutes<=60?"Starts in ":""}{time}</b> : <b>{Math.floor(hours/24)}d {hours%24}h to go</b>}
    <span>{minutes<=1440?formatDate(date,{weekday:"short",month:"short",day:"numeric"})+" · "+formatHour(hour):fallback}</span></>;
}
