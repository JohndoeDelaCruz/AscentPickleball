"use client";

import { CardParticles } from "./card-particles";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useAchievementRefresh } from "./club/achievement-events";
import { Elapsed } from "./court-moments";
import { NextGame } from "./player-pass";
import { DashboardWelcome } from "./dashboard-welcome";
import type { CourtsideScene } from "./courtside";
import { formatDate, formatHour } from "@/lib/booking";
import { playerBoardPath, playerQueuePath, playerRankingsPath, type CurrentMatch, type PlayerOpenPlay, type PlayerQueueStatus } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { MatchTeams } from "./match-teams";
import styles from "./paddle-stack.module.css";

function useCurrentMatches(playerHome: boolean, initial: PlayerOpenPlay | null) {
  const checkAchievements = useAchievementRefresh();
  const [snapshot, setSnapshot] = useState<PlayerOpenPlay | null>(initial);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const db = createClient();
    const controller = new AbortController();
    let reading = false;
    let usePlayerHome = playerHome;
    let previous = initial;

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
        if (playerHome && previous?.queue.some(entry =>
          !data.queue.some(next => next.session_id === entry.session_id)
          || (entry.status === "playing" && !data.queue.some(next =>
            next.session_id === entry.session_id && next.status === "playing" && next.court_name === entry.court_name))
        )) checkAchievements?.();
        previous = data;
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
  }, [playerHome, initial, checkAchievements]);

  return { snapshot, unavailable };
}

export function CurrentMatches() {
  const { snapshot, unavailable } = useCurrentMatches(false, null);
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

function queueUpdate(entry: PlayerQueueStatus, matches: CurrentMatch[]) {
  const { status, session_id, court_name, position, play_date, start_hour, end_hour } = entry;
  const liveMatch = status === "playing" ? matches.find(match =>
    match.session_id === session_id && match.court_name === court_name) : undefined;
  const score = liveMatch?.game;
  const time = `${formatDate(play_date, { month: "short", day: "numeric" })} · ${formatHour(start_hour)}–${formatHour(end_hour)}`;
  const ahead = position ? position - 1 : null;
  const scene: CourtsideScene = status === "opening" ? "next" : status === "ending" ? "evening" : status;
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
    waiting: ahead === null ? time : ahead === 0 ? "Keep your paddle ready." : `${ahead} ${ahead === 1 ? "player" : "players"} ahead of you.`,
    next: court_name ? `Head to ${court_name}.` : "Watch for your court assignment.",
    playing: score ? `Team A  ·  ${score.team_a}–${score.team_b}  ·  Team B` : time,
    resting: "Ask staff to rejoin the queue.",
    ending: time,
  }[status];

  const href = status === "playing" || status === "ending" ? playerBoardPath(session_id) : playerQueuePath(session_id);
  return { scene, title, detail, time, href, liveMatch };
}

type ScheduleProps = {
  initial: PlayerOpenPlay | null;
  initialTime: number;
  firstName: string;
  welcomeMessage: string;
  appointment?: {date:string;hour:number};
  avatar: ReactNode;
  membership: ReactNode;
  shortcuts: ReactNode;
  children: ReactNode;
};

export function PlayerHomeSchedule({ initial, initialTime, firstName, welcomeMessage, appointment, avatar, membership, shortcuts, children }: ScheduleProps) {
  const { snapshot, unavailable } = useCurrentMatches(true, initial);
  const { matches = [], queue = [] } = snapshot ?? {};
  const playing = queue.find(entry => entry.status === "playing");
  const primary = playing ?? queue.find(entry => entry.status === "next") ?? queue[0];
  const update = primary && queueUpdate(primary, matches);
  const featured = update?.liveMatch ?? matches[0];
  const courtCount = featured ? matches.filter(match => match.session_id === featured.session_id).length : 0;

  return <>
    <DashboardWelcome firstName={firstName} initialTime={initialTime} control={avatar}
      scene={update?.scene} actionLink={membership}
      messageLink={update && <Link href={update.href} prefetch={false} title={update.time}
        aria-label={`View player board for ${update.time} open play`}>
        Player board <ArrowRight size={13} aria-hidden="true" />
      </Link>}
      message={<span aria-live="polite" aria-atomic="true">
        {update ? <>{update.title}<span>{update.detail}</span></> : appointment
          ? <NextGame {...appointment} initialTime={initialTime} fallback={welcomeMessage}/> : welcomeMessage}
      </span>}>
      {shortcuts}
    </DashboardWelcome>
    {unavailable && <p className="notice" role="status">Live updates are paused. Reconnecting…</p>}
    {!primary && children}
    {(featured || primary) && <section className={`${styles.currentMatches} ${styles.playerOpenPlay}`} aria-label="Open play">
      {queue.filter(entry => entry !== primary).map(entry => {
        const other = queueUpdate(entry, matches);
        return <Link key={entry.session_id} className={styles.queueRankingsLink} href={other.href} prefetch={false}>
          {other.title} · {other.detail} · View player board
        </Link>;
      })}
      {featured && (
        <article className={styles.playerLiveCourt}>
          <CardParticles variant="badge" />
          <div className={styles.playerLiveCourtHeading}>
            <h2>{playing && update?.liveMatch ? "Your match" : "Live courts"}</h2>
            {!unavailable && <span className={styles.playerLiveBadge}>
              {courtCount === 1 ? "1 court live" : `${courtCount} courts live`}
            </span>}
          </div>
          <h3>{featured.court_name}<Elapsed start={featured.game.started_at}/></h3>
          <MatchTeams game={featured.game} />
          <div className={styles.playerLiveActions}>
            <Link href={playerBoardPath(featured.session_id)} className={styles.playerLivePrimary} prefetch={false}>
              View live courts
            </Link>
            <Link href={playerRankingsPath(featured.session_id)} prefetch={false}>Rankings</Link>
          </div>
        </article>
      )}
      {!featured && primary && (
        <Link href={playerRankingsPath(primary.session_id)} className={styles.queueRankingsLink} prefetch={false}>
          Session rankings
        </Link>
      )}
    </section>}
    {primary && children}
  </>;
}
