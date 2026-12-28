import test from "node:test";
import assert from "node:assert/strict";
import { posterFilename, posterPages, posterRows, type PosterData } from "../src/lib/paddle-session-poster";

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
    const board = { ...session, rankings: { minimum_games: 2, players } };
    const pages = Array.from({ length: posterPages(board) }, (_, i) => posterRows(board, i));
    assert.deepEqual(pages.flat(), players);
    assert.ok(pages.every(rows => rows.length <= 6 && (count <= 1 || rows.length > 1)));
    assert.deepEqual(posterRows(board, pages.length), []);
  }
});
