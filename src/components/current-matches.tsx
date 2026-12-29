"use client";

import { Ace } from "@/components/ace";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CourtsideCard } from "./courtside";
import { formatDate, formatHour } from "@/lib/booking";
import { playerBoardPath, playerQueuePath, playerRankingsPath, type CurrentMatch, type MatchScore, type PlayerOpenPlay, type PlayerQueueStatus } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { MatchTeams } from "./match-teams";
import styles from "./paddle-stack.module.css";

export function CurrentMatches({ playerHome = false, initial = null }: {
  playerHome?: boolean;
  initial?: PlayerOpenPlay | null;
}) {
  const [snapshot, setSnapshot] = useState<PlayerOpenPlay | null>(initial);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const db = createClient();
    const controller = new AbortController();
    let reading = false;
    let usePlayerHome = playerHome;

    async function read(): Promise<PlayerOpenPlay> {
      if (usePlayerHome) {
        const { data, error } = await db.rpc("paddle_stack_player_home").abortSignal(controller.signal);
        if (!error) return data as PlayerOpenPlay;
        if (error.code !== "PGRST202") throw error;
        usePlayerHome = false;
      }
      const { data, error } = await db.rpc("current_paddle_stack_matches").abortSignal(controller.signal);
      if (error) throw error;
      return { matches: (data ?? []) as CurrentMatch[], queue: [] };
    }

    async function refresh() {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const data = await read();
        if (controller.signal.aborted) return;
        setSnapshot(data);
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      } finally {
        reading = false;
      }
    }

    if (initial) setSnapshot(initial);
    else void refresh();
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [playerHome, initial]);

  if (playerHome) return snapshot ? <PlayerHomeOpenPlay snapshot={snapshot} unavailable={unavailable} /> : null;
  const matches = snapshot?.matches;
  if (!matches?.length) return null;

  return (
    <section className={styles.currentMatches} aria-labelledby="current-matches-title">
      <h2 id="current-matches-title">Live matches</h2>
      {unavailable && (
        <p className={styles.muted} role="status">Live scores are temporarily unavailable. Reconnecting…</p>
      )}
      <div className={styles.courts}>
        {matches.map(({ session_id, court_name, game }) => (
          <article className={`panel ${styles.panel}`} key={game.id}>
            <div className={styles.courtHeading}>
              <h3>{court_name}</h3>
              {!unavailable && <span className={styles.status}>Live</span>}
            </div>
            <MatchTeams game={game} />
            <Link className="text-link" href={playerBoardPath(session_id)} prefetch={false}
              aria-label={`Open player board for ${court_name}`}>
              Player board
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

function QueueCard({ entry, score }: { entry: PlayerQueueStatus; score?: MatchScore }) {
  const { status, session_id, court_name, position, play_date, start_hour, end_hour } = entry;
  const time = `${formatDate(play_date, { month: "short", day: "numeric" })} · ${formatHour(start_hour)}–${formatHour(end_hour)}`;
  const session = start_hour < 12 ? "Morning" : start_hour < 18 ? "Afternoon" : "Evening";
  const ahead = position ? position - 1 : null;
  const scene = status === "opening" ? "next" : status === "ending" ? "evening" : status;
  const title = {
    opening: "You’re checked in",
    waiting: position ? <>You’re <b>#{position}</b> in line</> : "You’re in the queue",
    next: <>You’re <b>up next!</b></>,
    playing: court_name ? <>Live on <b>{court_name}</b></> : "You’re on court",
    resting: <>Taking a <b>break</b></>,
    ending: "Session ending",
  }[status];
  const detail = {
    opening: "Staff will call the opening group.",
    waiting: ahead === null ? time : `${ahead} ${ahead === 1 ? "player" : "players"} ahead of you · ${session} session`,
    next: court_name ? `Grab your paddle and head to ${court_name}.` : "Watch for your court assignment.",
    playing: score ? `Team A  ·  ${score.team_a}–${score.team_b}  ·  Team B` : time,
    resting: "Ask staff when you’re ready to rejoin.",
    ending: time,
  }[status];

  return <CourtsideCard scene={scene} status={status} title={title} detail={detail}
    phrase={status === "ending" ? "See you soon!" : undefined}
    actions={<Link href={status === "playing" || status === "ending" ? playerBoardPath(session_id) : playerQueuePath(session_id)}
      prefetch={false} title={time} aria-label={`View player board for ${time} open play`}>
      View player board <ArrowRight aria-hidden="true" />
    </Link>} />;
}

function PlayerHomeOpenPlay({ snapshot: { matches, queue }, unavailable }: { snapshot: PlayerOpenPlay; unavailable: boolean }) {
  if (!matches.length && !queue.length) return null;
  const playing = queue.find((entry) => entry.status === "playing");
  const featured = matches.find((match) => match.session_id === playing?.session_id && match.court_name === playing.court_name)
    ?? matches[0];
  const courtCount = featured ? matches.filter((match) => match.session_id === featured.session_id).length : 0;

  return (
    <section className={`${styles.currentMatches} ${styles.playerOpenPlay}`} aria-label="Open play">
      {unavailable && <p className="notice" role="status">Live updates are paused. Reconnecting…</p>}
      {queue.map((entry) => <QueueCard key={entry.session_id} entry={entry}
        score={entry.status === "playing" ? matches.find(match =>
          match.session_id === entry.session_id && match.court_name === entry.court_name)?.game : undefined} />)}
      {featured && (
        <article className={styles.playerLiveCourt}>
          <div className={styles.playerLiveCourtHeading}>
            <h2>Live courts{!playing && <Ace scene="rally" size={54} />}</h2>
            {!unavailable && <span className={styles.playerLiveBadge}>
              {courtCount === 1 ? "1 court live" : `${courtCount} courts live`}
            </span>}
          </div>
          <h3>{featured.court_name}</h3>
          <MatchTeams game={featured.game} />
          <div className={styles.playerLiveActions}>
            <Link href={playerBoardPath(featured.session_id)} className={styles.playerLivePrimary} prefetch={false}>
              View live courts
            </Link>
            <Link href={playerRankingsPath(featured.session_id)} prefetch={false}>Rankings</Link>
          </div>
        </article>
      )}
      {!featured && queue[0] && (
        <Link href={playerRankingsPath(queue[0].session_id)} className={styles.queueRankingsLink} prefetch={false}>
          Session rankings
        </Link>
      )}
    </section>
  );
}
