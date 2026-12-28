import test from "node:test";
import assert from "node:assert/strict";
import { monthlyPoster, posterFilename, posterPages, posterRows, type PosterData } from "../src/lib/paddle-session-poster";

const session: PosterData = {
  play_date: "2026-03-31", start_hour: 19, end_hour: 23, status: "closed",
};

test("photo exports use the selected session date and distinguish format and page", () => {
  assert.equal(posterFilename(session, "feed", null), "ascent-open-play-2026-03-31-19h-photo-feed.png");
  assert.equal(posterFilename(session, "story", 1), "ascent-open-play-2026-03-31-19h-standings-2-story.png");
  assert.equal(posterPages(session), 0);
  assert.deepEqual(posterRows(session, 0), []);
});

test("multi-image standings preserve all server ranks, ties and unranked players in order", () => {
  for (let count = 0; count <= 50; count++) {
    const players = Array.from({ length: count }, (_, i) => ({
      id: String(i), name: "Player " + i, rank: i === count - 1 ? null : i < 2 ? 1 : i + 1,
      wins: 1, losses: 0, draws: 0, played: 1, points_for: 11, points_against: 9,
    }));
    const board: PosterData = { ...session, rankings: { minimum_games: 2, players } };
    const pages: ReturnType<typeof posterRows>[] = Array.from({ length: posterPages(board) }, (_, i) => posterRows(board, i));
    assert.deepEqual(pages.flat(), players);
    assert.ok(pages.every(rows => rows.length <= 6 && (count <= 1 || rows.length > 1)));
    assert.deepEqual(posterRows(board, pages.length), []);
  }
});

test("monthly exports use the selected month and keep tied players' portraits separate", () => {
  const record = { name: "Sam", wins: 4, played: 5, losses: 1, draws: 0, sessions: 2,
    point_difference: 9, is_you: false, leader_photo: null };
  const { board, avatars } = monthlyPoster({
    month: "2025-12-01", current_month: "2026-01-01", first_month: "2025-09-01",
    minimum_matches: 5, minimum_sessions: 2,
    players: [
      { ...record, place: 1, position: 1, avatar_data: "first" },
      { ...record, place: 1, position: 2, leader_photo: "second" },
      { ...record, place: null, position: 3, sessions: 1 },
    ],
  });
  const rows = posterRows(board, 0);
  assert.deepEqual(rows.map(({ rank }) => rank), [1, 1, null]);
  assert.deepEqual(rows.map(({ id }) => avatars[id]), ["first", "second", undefined]);
  assert.equal(board.minimum_sessions, 2);
  assert.equal(board.rankings.minimum_games, 5);
  assert.equal(posterFilename(board, "feed", 0), "ascent-monthly-2025-12-standings-1-feed.png");
  assert.equal(posterFilename(board, "story", 1), "ascent-monthly-2025-12-standings-2-story.png");
});
