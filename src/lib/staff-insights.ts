import type { PosBooking, PosData } from "./pos";
import { activeCourts } from "./courts";
import { addDays } from "./booking";

export type DayInsights = {
  month:number; prior:number; target:number|null; playing:number[];
  hours:{day:string;hour:number;net:number}[];
  schedule:{start:number;end:number;kind:string;court_ids?:number[]|null}[]|null;
};

export function dayCourts(data:PosData, stats:DayInsights, date:string, currentHour:number|null) {
  const reservations=data.bookings.filter(b=>b.booking_date===date && b.booking_type==="court"
    && ["confirmed","awaiting_payment","awaiting_verification","blocked"].includes(b.status));
  return activeCourts(data.courts).map(court=>{
    const bookings=reservations.filter(b=>b.court_id===court.id);
    const slots=stats.schedule?.filter(b=>!b.court_ids || b.court_ids.includes(court.id))??[];
    const covers=(b:PosBooking,h:number)=>b.start_hour<=h && b.start_hour+b.duration>h;
    let total=0, reserved=0;
    for (let hour=0;hour<24;hour+=0.5) {
      if (!slots.some(b=>b.kind==="court" && b.start<=hour && b.end>hour)) continue;
      if (bookings.some(b=>b.status==="blocked" && covers(b,hour))) continue;
      total += 0.5;
      if (bookings.some(b=>b.status==="confirmed" && covers(b,hour))) reserved += 0.5;
    }
    const now=currentHour;
    const occupied=now===null?null:bookings.find(b=>covers(b,now));
    const slot=now===null?null:slots.find(b=>b.start<=now && b.end>now);
    const status=now===null?"Private hours":stats.playing.includes(court.id)?"Match live":
      occupied?.status==="blocked"?"Blocked":occupied?.status==="confirmed"?"Reserved":
      occupied?"On hold":slot?.kind==="open_play"?"Open play":slot?"Available":"Closed";
    return {...court,total,reserved,status};
  });
}

export function heatRows(date:string, hours:DayInsights["hours"]) {
  const values=new Map(hours.map(h=>[h.day+"-"+h.hour,h.net]));
  return Array.from({length:7},(_,i)=>{
    const day=addDays(date,i-6);
    return {day,values:Array.from({length:24},(_,hour)=>values.get(day+"-"+hour)??0)};
  });
}
