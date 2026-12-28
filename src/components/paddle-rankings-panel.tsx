"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, ImagePlus, Trophy } from "lucide-react";
import { formatDate, formatHour } from "@/lib/booking";
import type { MonthlyLeaderboard, StackBoard } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { useAnimatedModal } from "./use-animated-modal";
import { Modal } from "./modal";
import { WorkspaceTabs } from "./workspace-tabs";
import { PaddleStackRankings, RankingsTable } from "./paddle-stack-rankings";
import { usePaddleStackAvatarState } from "./use-paddle-stack-avatars";
import { monthlyPoster } from "@/lib/paddle-session-poster";
import { RankingsPhoto } from "./paddle-session-photo";
import styles from "./paddle-stack.module.css";
import panel from "./paddle-rankings-panel.module.css";

const tabs = [{ id: "session", label: "Session" }, { id: "monthly", label: "Monthly" }] as const;
const rate = new Intl.NumberFormat("en-PH", { style: "percent" });

type Leader = { id: string; name: string; rank: number | null; wins: number; played: number; avatar?: string };

function Podium({ players, title }: { players: Leader[]; title: string }) {
  const leaders = players.filter(({ rank }) => rank !== null && rank <= 3);
  if (!leaders.length) return null;
  const classic = leaders.length === 3 && leaders.every((player, i) => player.rank === i + 1);
  return (
    <section className={panel.podium} aria-label={title}>
      <h3><Trophy size={16} aria-hidden="true" />{title}</h3>
      <div className={panel.places} data-classic={classic || undefined}>
        {leaders.map(({ id, name, rank, avatar, wins, played }) => (
          <div className={panel.place} key={id} data-place={rank}>
            <span className={panel.portrait} aria-hidden="true">
              {avatar ? <img src={avatar} alt="" width={64} height={64} />
                : name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase()}
              {rank === 1 && <Crown size={21} fill="currentColor" strokeWidth={1.4} />}
            </span>
            <strong>{name}</strong>
            <span>{rate.format(wins / played)} wins</span>
            <b><span className="sr-only">Rank </span>{rank}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function MonthlyStandings() {
  const [photo, setPhoto] = useState<ReturnType<typeof monthlyPoster>>();
  const [month, setMonth] = useState<string>();
  const [attempt, retry] = useState(0);
  const [data, setData] = useState<MonthlyLeaderboard | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await createClient().rpc("paddle_stack_monthly_leaderboard", { p_month: month })
          .abortSignal(controller.signal);
        if (result.error || !result.data) throw new Error();
        if (!controller.signal.aborted) setData(result.data as MonthlyLeaderboard);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [month, attempt]);

  if (photo) return <RankingsPhoto {...photo} onBack={() => setPhoto(undefined)} />;
  if (failed) return <div className={panel.empty} role="alert">
    Monthly rankings couldn’t load.
    <button className="button button-small" onClick={() => { setFailed(false); retry(n => n + 1); }}>Retry</button>
  </div>;
  if (!data) return <p className={panel.empty} role="status">Loading monthly rankings…</p>;
  return (
    <>
      <div className={styles.rankingsPanelContent} tabIndex={0} role="region" aria-label="Monthly rankings">
        <MonthlyTable data={data} onMonthChange={date => {
          setData(null);
          setMonth(date);
        }} />
      </div>
      {data.players.length > 0 && (
        <div className={panel.footer}>
          <button className="button button-dark" onClick={() => setPhoto(monthlyPoster(data))}>
            <ImagePlus size={19} aria-hidden="true" /> Create monthly photo
          </button>
        </div>
      )}
    </>
  );
}

function MonthlyTable({ data, onMonthChange }: { data: MonthlyLeaderboard; onMonthChange: (date: string) => void }) {
  const { month: date, first_month, current_month, minimum_matches, minimum_sessions } = data;
  function move(offset: number) {
    const next = new Date(date + "T12:00:00Z");
    next.setUTCMonth(next.getUTCMonth() + offset);
    onMonthChange(next.toISOString().slice(0, 10));
  }
  const players = data.players.map(p => ({
    ...p, rank: p.place, id: String(p.position), avatar: p.avatar_data ?? p.leader_photo ?? undefined,
  }));
  return (
    <div className={styles.rankings}>
      <nav className={panel.month} aria-label="Leaderboard month">
        <button className="icon-button" aria-label="Previous month" disabled={date <= first_month} onClick={() => move(-1)}>
          <ChevronLeft size={19} />
        </button>
        <time dateTime={date.slice(0, 7)} aria-live="polite">{formatDate(date, { month: "long", year: "numeric" })}</time>
        <button className="icon-button" aria-label="Next month" disabled={date >= current_month} onClick={() => move(1)}>
          <ChevronRight size={19} />
        </button>
      </nav>
      <Podium players={players} title={date === current_month ? "Monthly leaders" : "Month results"} />
      <p className={styles.muted}>Monthly rankings include registered players in completed sessions.</p>
      {players.length ? (
        <RankingsTable rankings={{ players, minimum_games: minimum_matches }} minimumSessions={minimum_sessions}
          final={date !== current_month} inPanel groupUnranked />
      ) : (
        <div className={panel.empty}>
          <Trophy size={26} aria-hidden="true" />
          <strong>No scored matches for registered players.</strong>
          {minimum_matches} games across {minimum_sessions} sessions to qualify.
        </div>
      )}
    </div>
  );
}

export function MonthlyRankingsButton() {
  const [open, setOpen, closing] = useAnimatedModal<true>();
  return (
    <>
      <button className="button button-small" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Trophy size={17} aria-hidden="true" /> Monthly rankings
      </button>
      {open && <Modal title="Monthly rankings" placement="right" className={styles.rankingsPanel}
        closing={closing} onClose={() => setOpen(null)}>
        <MonthlyStandings />
      </Modal>}
    </>
  );
}

function SessionStandings({ board, session, reconnecting, avatars }: {
  board: StackBoard; session: string; reconnecting: boolean; avatars: Record<string, string>;
}) {
  const final = board.status === "closed";
  return (
    <>
      {reconnecting && <p className="notice" role="status">Showing the last standings while the connection recovers.</p>}
      <div className={styles.rankingsSession}>
        <span>{formatDate(board.play_date, { month: "short", day: "numeric" })} · {formatHour(board.start_hour)}–{formatHour(board.end_hour)}</span>
        <span className={styles.rankingsStatus} data-status={reconnecting ? undefined : board.status}>
          {reconnecting ? "Reconnecting" : final ? "Final" : board.status === "playing" ? "Live"
            : board.status === "ending" ? "Finishing games" : "Check-in"}
        </span>
      </div>
      <Podium players={board.rankings?.players.map(p => ({ ...p, avatar: avatars[p.id] })) ?? []}
        title={final ? "Final podium" : "Session leaders"} />
      <PaddleStackRankings rankings={board.rankings} playerAvatars={avatars} final={final} session={session} inPanel />
    </>
  );
}

export function PaddleRankingsPanel({ board, session, initialView, reconnecting, closing, onClose }: {
  board: StackBoard; session: string; initialView: "session" | "photo";
  reconnecting: boolean; closing: boolean; onClose: () => void;
}) {
  const [view, setView] = useState<"session" | "monthly" | "photo">(initialView);
  const { avatars, loading } = usePaddleStackAvatarState(session, view === "monthly" ? undefined : board.rankings);
  return (
    <Modal title={view === "photo" ? "Session photo" : "Rankings"} placement="right"
      className={styles.rankingsPanel} closing={closing} onClose={onClose}>
      {view === "photo" ? (
        <RankingsPhoto board={board} reconnecting={reconnecting} avatars={avatars} loadingAvatars={loading}
          onBack={initialView === "session" ? () => setView("session") : undefined} />
      ) : (
        <>
          <div className={panel.tabs}>
            <WorkspaceTabs id="staff-ranks" items={tabs} value={view} onChange={setView} label="Rankings period" />
          </div>
          {tabs.map(({ id }) => (
            <div key={id} id={`staff-ranks-panel-${id}`}
              className={id === "monthly" ? panel.monthlyView : styles.rankingsPanelContent}
              hidden={id !== view} role="tabpanel" aria-labelledby={`staff-ranks-tab-${id}`} tabIndex={0}>
              {id === view && (id === "monthly" ? <MonthlyStandings /> :
                <SessionStandings board={board} session={session} reconnecting={reconnecting} avatars={avatars} />)}
            </div>
          ))}
          {view === "session" && (
            <div className={panel.footer}>
              <button className="button button-dark" onClick={() => setView("photo")}>
                <ImagePlus size={19} aria-hidden="true" /> Create session photo
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
