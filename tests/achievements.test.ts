import assert from "node:assert/strict";
import test from "node:test";
import { achievements, categories, highlights, upcoming } from "../src/lib/achievements";
import { acknowledgeUnlocks, detectUnlocks } from "../src/lib/achievement-unlocks";
import type { RecordStats } from "../src/lib/ascent-club";

const fresh: RecordStats = {
  played: 0,
  wins: 0,
  losses: 0,
  visits: 0,
  sessions: 0,
  minutes: 0,
  points: 0,
  streak: 0,
  rating: null,
  change: null,
  first: null,
  history: [],
  partner: null,
  together: null,
  sessionTitles: 0,
  kudos: 0,
};

test("collection has 100 unique, reachable achievements across 10 categories", () => {
  const all = achievements(fresh);
  assert.equal(all.length, 100);
  assert.equal(new Set(all.map((a) => a.id)).size, 100);
  assert.equal(new Set(all.map((a) => a.label)).size, 100);
  assert.equal(categories.length, 10);
  assert.equal(upcoming(all).length, 10);
  assert.equal(highlights(all).length, 0);
  for (const category of categories) {
    const goals = all.filter((a) => a.category === category).map((a) => a.goal);
    assert.ok(goals.every((n, i) => n > (goals[i - 1] ?? 0)));
    if (category === "sessionTitles") assert.ok(Math.max(...goals) <= 6);
  }
  for (const item of all) {
    const get = (count: number) =>
      achievements({ ...fresh, [item.category]: count }).find((a) => a.id === item.id)!;
    assert.equal(get(item.goal - 1).earned, false, item.id);
    assert.equal(get(item.goal).earned, true, item.id);
    assert.equal(get(item.goal + 1).progress, 1);
  }
  const completed = achievements({ ...fresh, ...Object.fromEntries(categories.map((k) => [k, 100000])) });
  assert.equal(completed.filter((a) => a.earned).length, 100);
  assert.equal(upcoming(completed).length, 0);
});

test("existing achievements keep thresholds, preview and card select distinct earned goals", () => {
  const all = achievements({
    ...fresh,
    played: 25,
    wins: 10,
    streak: 3,
    visits: 5,
    points: 100,
    sessionTitles: 1,
    minutes: 59,
  });
  for (const label of [
    "First rally",
    "First win",
    "10 wins",
    "Champion",
    "Hot streak",
    "Regular",
    "25 games",
    "Centurion",
  ]) {
    assert.ok(all.find((a) => a.label === label)?.earned, label);
  }
  const best = highlights(all);
  assert.equal(best.length, 3);
  assert.equal(new Set(best.map((a) => a.category)).size, 3);
  assert.ok(best.every((a) => a.earned));
  assert.equal(upcoming(all)[0].goal, 60);
  assert.equal(upcoming(all)[0].category, "minutes");
});

test("missing recognition results stay unavailable instead of appearing locked", () => {
  const all = achievements({ ...fresh, sessionTitles: undefined, kudos: undefined });
  assert.equal(all.filter((a) => a.unavailable).length, 16);
  assert.ok(upcoming(all).every((a) => !a.unavailable));
  assert.equal(upcoming(all).length, 8);
});

test("first visit is silent and later unlocks are grouped without replaying", () => {
  const old = { ...fresh, played: 24, wins: 9, streak: 2, partner: "Private name" };
  const first = detectUnlocks(old, null);
  assert.deepEqual(first.unlocked, []);
  assert.equal(first.stored.includes("Private name"), false);
  const after = { ...old, played: 25, wins: 10, streak: 3 };
  const update = detectUnlocks(after, first.stored);
  assert.deepEqual(update.unlocked.map(a => a.label).sort(), ["10 wins", "25 games", "Hot streak"]);
  assert.deepEqual(detectUnlocks(after, update.stored).unlocked, update.unlocked);
  const acknowledged = acknowledgeUnlocks(update.stored, update.unlocked);
  assert.deepEqual(detectUnlocks(after, acknowledged).unlocked, []);
  const corrected = detectUnlocks(old, acknowledged);
  assert.deepEqual(detectUnlocks(after, corrected.stored).unlocked, []);
  assert.deepEqual(detectUnlocks(after, "invalid").unlocked, []);
});

test("an unavailable category catches up independently without replaying old titles", () => {
  const offline = { ...fresh, kudos: undefined, sessionTitles: undefined };
  const initial = detectUnlocks(offline, null);
  const restored = detectUnlocks({ ...fresh, kudos: 2, sessionTitles: 1, played: 1 }, initial.stored);
  assert.deepEqual(restored.unlocked.map(a => a.label), ["First rally"]);
  const missing = detectUnlocks(offline, restored.stored);
  const later = detectUnlocks({ ...fresh, kudos: 3, sessionTitles: 1 }, missing.stored);
  assert.deepEqual(later.unlocked.map(a => a.id), ["kudos-3"]);
});
