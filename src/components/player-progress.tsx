import { Award, Flame, Medal, Trophy, UsersRound, Swords } from "lucide-react";
import { formatDate } from "@/lib/booking";
import { sessionTotals, type Insights } from "@/lib/play-insights";
import css from "./player-progress.module.css";

export function PlayerProgress({insights,today,record,titles}:{
  insights?:Insights|null; today:string; record:{played:number;wins:number}; titles:number;
}) {
  const months = Array.from({length:6},(_,i)=>{
    const d=new Date(today.slice(0,7)+"-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth()+i-5);
    const month=d.toISOString().slice(0,7);
    const row=insights?.months.find(m=>m.month===month);
    return {month,played:row?.played??0,wins:row?.wins??0};
  });
  const max=Math.max(1,...months.map(m=>m.played));
  const badges=[
    {icon:Medal,label:"First rally",earned:record.played>0},
    {icon:Award,label:"First win",earned:record.wins>0},
    {icon:Flame,label:"10 wins",earned:record.wins>=10},
    {icon:Trophy,label:"Champion",earned:titles>0},
  ];
  return <section className={css.panel}>
    {!!insights && <>
      <header><h2>Monthly form</h2><small>Last 6 months</small></header>
      <div className={css.plot}>
        {months.map(({month,played,wins})=><div key={month} title={wins+" wins in "+played+" games"}>
          <b>{wins}/{played}</b>
          <div><i style={{height:played/max*100+"%"}}/><em style={{height:wins/max*100+"%"}}/></div>
          <span>{formatDate(month+"-01",{month:"short"})}</span>
        </div>)}
      </div>
      <p className={css.legend}>Wins <span>/</span> Games played</p>
    </>}
    <header><h2>Achievements</h2><small>{badges.filter(b=>b.earned).length} of {badges.length}</small></header>
    <ul className={css.badges}>
      {badges.map(({icon:Icon,label,earned})=><li key={label} data-earned={earned}>
        <span><Icon size={22} aria-hidden="true"/></span>{label}
        <span className="sr-only">{earned?"Earned":"Locked"}</span>
      </li>)}
    </ul>
  </section>;
}

export function Recap({data}: {data:Insights}) {
  if(!data.games.length || !data.date) return null;
  const {wins,losses,best,points}=sessionTotals(data.games);
  return <section className={css.panel}>
    <header><h2>Your session</h2><small>{formatDate(data.date,{month:"short",day:"numeric"})}</small></header>
    <div className={css.form} aria-label="Games in order">
      {data.games.map(game=><span key={game.id} data-win={game.for>game.against} title={game.for+"–"+game.against}>
        {game.for===game.against?"D":game.for>game.against?"W":"L"}
      </span>)}
    </div>
    <p className={css.line}>{wins}W · {losses}L · {points} team points{best>1 && " · "+best+" wins in a row"}</p>
    {[false,true].map(opponent=><details key={String(opponent)} className={css.people}>
      <summary>{opponent?<Swords size={17}/>:<UsersRound size={17}/>}{opponent?"Head-to-head":"Partner chemistry"}</summary>
      {data.people.filter(p=>p.opponent===opponent).map(p=><div key={p.id}>
        <strong>{p.name}</strong><span>{p.wins}W · {p.losses}L{p.played>p.wins+p.losses && " · "+(p.played-p.wins-p.losses)+"D"}</span>
        <b>{Math.round(100*p.wins/p.played)}%</b>
      </div>)}
    </details>)}
  </section>;
}
