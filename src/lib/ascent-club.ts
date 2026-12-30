export const titles = {
  player: "Player card",
  events: "Competitions",
  partners: "Partners",
  coaching: "Coaching",
  rewards: "Rewards",
  wrapped: "Wrapped",
};
export type View = keyof typeof titles;
export type ClubProps = {
  staff: boolean;
  manager: boolean;
  today: string;
  name: string;
  avatar?: string | null;
  level?: string;
};
export type Actions = ClubProps & {
  busy: boolean;
  act: (
    operation: string,
    args: Record<string, unknown>,
    success: string,
    confirm?: string,
  ) => Promise<boolean>;
};
export type RecordStats = {
  played: number;
  wins: number;
  losses: number;
  visits: number;
  sessions: number;
  minutes: number;
  points: number;
  streak: number;
  rating: number | null;
  change: number | null;
  first: string | null;
  history: number[];
  partner: string | null;
  together: number | null;
};
export type Team = { id: string; name: string; mine: boolean };
export type Game = {
  id: string;
  round_no: number;
  slot: number;
  a: string;
  b: string | null;
  score_a: number | null;
  score_b: number | null;
};
export type Competition = {
  id: string;
  title: string;
  format: "round_robin" | "elimination" | "league";
  capacity: number;
  starts: string;
  state: "open" | "live" | "final" | "cancelled";
  teams: Team[];
  games: Game[];
};
export type Person = {
  id: string;
  name: string;
  level: string;
  invite?: { id: string; outgoing: boolean; day: string; state: "pending" | "accepted" };
};
export type Lessons = {
  lessons: {
    id: string;
    coach: string;
    day: string;
    start_hour: number;
    end_hour: number;
    fee: number;
    booking: string | null;
    court: string | null;
    customer: string | null;
  }[];
  bookings: { id: string; date: string; start: number; end: number; court: string }[];
};
export type Rewards = {
  wallet: { balance: number; earned: number; spent: number };
  rewards: { id: string; name: string; cost: number }[];
  claims: {
    id: string;
    name: string;
    reward: string;
    cost: number;
    code: string | null;
    fulfilled: string | null;
    player: string;
  }[];
};
export type Responses = {
  events: { events: Competition[] };
  player: RecordStats;
  wrapped: RecordStats;
  partners: { visible: boolean; people: Person[] };
  coaching: Lessons;
  rewards: Rewards;
};

export function standings(e: Competition) {
  const rows = e.teams.map((team) => ({ ...team, played: 0, wins: 0, diff: 0, points: 0, round: 0 }));
  for (const g of e.games) {
    const a = rows.find((t) => t.id === g.a),
      b = rows.find((t) => t.id === g.b);
    if (!a) continue;
    a.round = Math.max(a.round, g.round_no);
    if (!b) continue;
    b.round = Math.max(b.round, g.round_no);
    if (g.score_a === null || g.score_b === null) continue;
    const diff = g.score_a - g.score_b;
    a.played++;
    b.played++;
    a.diff += diff;
    b.diff -= diff;
    a.points += g.score_a;
    b.points += g.score_b;
    const winner = diff > 0 ? a : b;
    winner.wins++;
    winner.round = Math.max(winner.round, g.round_no + 1);
  }
  return rows.sort(
    (a, b) =>
      (e.format === "elimination" ? b.round - a.round : 0) ||
      b.wins - a.wins ||
      b.diff - a.diff ||
      b.points - a.points,
  );
}

export function achievements(s: RecordStats) {
  return [
    { label: "First win", count: s.wins, goal: 1 },
    { label: "Hot streak", count: s.streak, goal: 3 },
    { label: "Regular", count: s.visits, goal: 5 },
    { label: "25 games", count: s.played, goal: 25 },
    { label: "10 wins", count: s.wins, goal: 10 },
    { label: "Centurion", count: s.points, goal: 100 },
  ];
}
