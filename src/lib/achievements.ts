import type { RecordStats } from "./ascent-club";

export const collectionPath = "/club?view=achievements";
export const groups = {
  played: "Games",
  wins: "Wins",
  streak: "Win streaks",
  visits: "Days played",
  sessions: "Open play",
  points: "Team points",
  minutes: "Court time",
  together: "Partnerships",
  sessionTitles: "Session titles",
  kudos: "Kudos",
};
export type Category = keyof typeof groups;
type Target = [number, string];

// Keep the six original club goals and the four Home highlights at their original thresholds.
const goals: Record<Category, Target[]> = {
  played: [
    [1, "First rally"],
    [3, "Third game"],
    [5, "Finding form"],
    [10, "Double digits"],
    [15, "In rhythm"],
    [25, "25 games"],
    [40, "Rally regular"],
    [50, "Half century"],
    [75, "Court veteran"],
    [100, "100 games"],
    [150, "Court staple"],
    [250, "250 club"],
    [500, "500 club"],
    [1000, "1,000 club"],
  ],
  wins: [
    [1, "First win"],
    [5, "High five"],
    [10, "10 wins"],
    [20, "Twenty up"],
    [35, "Winner’s circle"],
    [50, "Golden fifty"],
    [75, "Top form"],
    [100, "100 wins"],
    [200, "Double century"],
    [500, "Hall of fame"],
  ],
  streak: [
    [2, "Back to back"],
    [3, "Hot streak"],
    [4, "Four straight"],
    [5, "On fire"],
    [6, "Six straight"],
    [7, "Lucky seven"],
    [8, "Blazing eight"],
    [10, "Perfect ten"],
    [12, "Unstoppable"],
    [15, "Untouchable"],
  ],
  visits: [
    [2, "Welcome back"],
    [5, "Regular"],
    [10, "Familiar face"],
    [15, "In the habit"],
    [25, "Home court"],
    [40, "Club fixture"],
    [60, "Sixty days"],
    [90, "Seasoned"],
    [120, "Always here"],
    [200, "Club legend"],
  ],
  sessions: [
    [1, "First session"],
    [3, "Stack starter"],
    [7, "In rotation"],
    [12, "A dozen in"],
    [20, "Open play pro"],
    [30, "Stack regular"],
    [50, "Full rotation"],
    [75, "Crowd favorite"],
    [100, "Stack star"],
    [150, "Stack legend"],
  ],
  points: [
    [10, "On the board"],
    [25, "Quick start"],
    [50, "Fifty points"],
    [100, "Centurion"],
    [250, "Point maker"],
    [500, "Big hitter"],
    [1000, "Four figures"],
    [2500, "Point machine"],
    [5000, "Score master"],
    [10000, "Five figures"],
  ],
  minutes: [
    [30, "Warmed up"],
    [60, "First hour"],
    [180, "Triple hour"],
    [300, "Five hours"],
    [600, "Endurance"],
    [1200, "Long game"],
    [2400, "Marathoner"],
    [3600, "Iron legs"],
    [6000, "100 hours"],
    [12000, "200 hours"],
  ],
  together: [
    [2, "Run it back"],
    [3, "In sync"],
    [5, "Doubles duo"],
    [8, "Side by side"],
    [12, "Perfect pair"],
    [20, "Teamwork"],
    [30, "Dynamic duo"],
    [50, "Better together"],
    [75, "Dream team"],
    [100, "Power pair"],
  ],
  // The recognition RPC returns the most recent six titles and lifetime kudos.
  sessionTitles: [
    [1, "Champion"],
    [2, "Two crowns"],
    [3, "Hat trick"],
    [4, "Four crowns"],
    [5, "Five crowns"],
    [6, "Six crowns"],
  ],
  kudos: [
    [1, "First kudos"],
    [3, "Applause"],
    [5, "Well played"],
    [10, "Fan favorite"],
    [15, "Big cheers"],
    [25, "Club favorite"],
    [40, "Local hero"],
    [60, "Standing ovation"],
    [80, "All smiles"],
    [100, "Crowd icon"],
  ],
};

const units: Record<Category, [string, string]> = {
  played: ["scored game", "scored games"],
  wins: ["win", "wins"],
  streak: ["straight win", "straight wins"],
  visits: ["day played", "days played"],
  sessions: ["open play session", "open play sessions"],
  points: ["team point", "team points"],
  minutes: ["minute", "minutes"],
  together: ["game with one partner", "games with one partner"],
  sessionTitles: ["session title", "session titles"],
  kudos: ["kudos received", "kudos received"],
};

export const categories = Object.keys(groups) as Category[];
const catalog = categories.flatMap((category) =>
  goals[category].map(([goal, label], i, items) => {
    const hours = category === "minutes" && goal % 60 === 0;
    const target = hours ? goal / 60 : goal;
    const unit = hours
      ? target === 1
        ? "hour on court"
        : "hours on court"
      : units[category][target === 1 ? 0 : 1];
    return {
      id: category + "-" + goal,
      category,
      label,
      goal,
      requirement: target.toLocaleString("en-US") + " " + unit,
      tier: Math.floor((4 * i) / items.length),
    };
  }),
);

export function achievements(stats: RecordStats) {
  return catalog.map((item) => {
    const value = stats[item.category];
    const unavailable =
      value === undefined && (item.category === "sessionTitles" || item.category === "kudos");
    const count = value ?? 0;
    return {
      ...item,
      count,
      unavailable,
      earned: count >= item.goal,
      progress: Math.min(1, count / item.goal),
    };
  });
}
export type Achievement = ReturnType<typeof achievements>[number];

// Show the highest milestone in each category before repeating a theme.
export function highlights(all: Achievement[], limit = 3) {
  const best = new Map<Category, Achievement>();
  for (const item of all) if (item.earned) best.set(item.category, item);
  return [...best.values()]
    .sort(
      (a, b) =>
        b.tier - a.tier || Number(b.category === "sessionTitles") - Number(a.category === "sessionTitles"),
    )
    .slice(0, limit);
}
export function upcoming(all: Achievement[]) {
  const seen = new Set<Category>();
  return all
    .filter((item) => {
      if (item.earned || item.unavailable || seen.has(item.category)) return false;
      seen.add(item.category);
      return true;
    })
    .sort((a, b) => b.progress - a.progress || a.goal - b.goal);
}
