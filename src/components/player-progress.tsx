import { UsersRound, Swords } from "lucide-react";
import { formatDate } from "@/lib/booking";
import { sessionTotals, type Insights } from "@/lib/play-insights";
import { AchievementSnapshot } from "./club/achievement-events";
import { AchievementPreview } from "./club/achievement-preview";
import type { RecordStats } from "@/lib/ascent-club";
import css from "./player-progress.module.css";

export function PlayerProgress({insights,today,stats}:{
  insights?:Insights|null; today:string; stats?: RecordStats;
}) {
  const months = Array.from({length:6},(_,i)=>{
    const d=new Date(today.slice(0,7)+"-01T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth()+i-5);
    const month=d.toISOString().slice(0,7);
    const row=insights?.months.find(m=>m.month===month);
    return {month,played:row?.played??0,wins:row?.wins??0};
  });
  const max=Math.max(1,...months.map(m=>m.played));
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
    {stats && <AchievementSnapshot stats={stats}/>}
    <AchievementPreview stats={stats}/>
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
