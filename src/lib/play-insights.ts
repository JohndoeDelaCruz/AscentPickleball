import type { StackBoard } from "./paddle-stack";

export type Insights = {
  player: string | null;
  session: string | null;
  date: string | null;
  months: {month:string; played:number; wins:number}[];
  games: {id:string; for:number; against:number}[];
  people: {id:string; name:string; opponent:boolean; played:number; wins:number; losses:number}[];
};

export function estimateWait(board: StackBoard, id:string, now:number) {
  if (board.status !== "playing" || board.opening_shuffle_pending) return null;
  const lineup = board.next_players ?? board.waiting.slice(0,4).map(p=>p.id);
  const queue = [...lineup, ...board.waiting.filter(p=>!lineup.includes(p.id)).map(p=>p.id)];
  const index = queue.indexOf(id);
  if (index<0 || queue.length < (Math.floor(index/4)+1)*4) return null;
  const history = board.results.length ? board.results : board.courts.flatMap(c=>c.game?.finished_at ? [c.game] : []);
  const minutes = history.flatMap(g => {
    if (!g.started_at || !g.finished_at) return [];
    const n=(Date.parse(g.finished_at)-Date.parse(g.started_at))/60000;
    return n>=1 && n<=90 ? [n] : [];
  }).sort((a,b)=>a-b);
  const typical = minutes.length ? minutes[Math.floor(minutes.length/2)] : 15;
  const ready = board.courts.filter(c=>c.active).map(({game})=>{
    if (!game || game.finished_at) return 0;
    return game.started_at ? Math.max(1,typical-(now-Date.parse(game.started_at))/60000) : typical;
  });
  if (!ready.length) return null;
  for(let i=0;i<Math.floor(index/4);i++) ready[ready.indexOf(Math.min(...ready))]+=typical;
  return Math.ceil(Math.min(...ready));
}

export function sessionTotals(games:Insights["games"]) {
  let wins=0,losses=0,points=0,streak=0,best=0;
  for (const game of games) {
    points+=game.for;
    if(game.for>game.against) { wins++; best=Math.max(best,++streak); }
    else { streak=0; if(game.for<game.against) losses++; }
  }
  return {wins,losses,points,best};
}
