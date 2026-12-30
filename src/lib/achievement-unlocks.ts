import { achievements, categories, type Achievement, type Category } from "./achievements";
import type { RecordStats } from "./ascent-club";

// Only remember which thresholds have been reached, never names, scores or dates.
// Missing categories (e.g. a failed recognition request) get their own first observation.
type Seen = Partial<Record<Category, number>>;

function readSeen(stored: string | null) {
  let previous: Seen = {};
  try {
    const parsed = JSON.parse(stored ?? "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) previous = parsed;
  } catch {
    /* Treat unreadable storage as a first visit. */
  }
  const seen: Seen = {};
  for (const category of categories) {
    const old = previous[category];
    if (typeof old === "number" && Number.isFinite(old) && old >= 0) seen[category] = old;
  }
  return seen;
}

export function acknowledgeUnlocks(stored: string | null, items: Achievement[]) {
  const seen = readSeen(stored);
  for (const item of items) seen[item.category] = Math.max(item.goal, seen[item.category] ?? 0);
  return JSON.stringify(seen);
}

export function detectUnlocks(stats: RecordStats, stored: string | null) {
  const previous = readSeen(stored);
  const seen = { ...previous };
  for (const category of categories) {
    if (stats[category] !== undefined) seen[category] ??= 0;
  }
  const all = achievements(stats);
  const unlocked = all.filter((item) => {
    if (!item.earned) return false;
    const old = previous[item.category];
    if (old !== undefined) return item.goal > old;
    // Seed only new categories. Leave unlocks pending until the popup appears.
    seen[item.category] = Math.max(seen[item.category] ?? 0, item.goal);
    return false;
  });
  unlocked.sort(
    (a, b) =>
      b.tier - a.tier || Number(b.category === "sessionTitles") - Number(a.category === "sessionTitles"),
  );
  return { unlocked, stored: JSON.stringify(seen) };
}
