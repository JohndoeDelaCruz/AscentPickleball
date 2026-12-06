"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent, type HTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ArrowUpToLine, Copy, ExternalLink, GripVertical, ListOrdered, QrCode, Trash2, Trophy, UserPlus } from "lucide-react";
import { z } from "zod";
import { formatDate, formatHour, isPastSlot } from "@/lib/booking";
import { createClient } from "@/lib/supabase/client";
import {
  playerBoardPath,
  stackError,
  stackSkillLabels,
  type ScoreAction,
  type StackBoard,
  type StackCourt,
  type StackGame,
  type StackPlayer,
  type StackPlayerStats,
  type StackSession,
  type StackSkill,
} from "@/lib/paddle-stack";
import { Modal } from "./modal";
import { MatchTeams } from "./match-teams";
import { PaddleStackRankings } from "./paddle-stack-rankings";
import { useAnimatedModal } from "./use-animated-modal";
import { useQueueLongPress } from "./use-queue-long-press";
import { WorkspaceTabs } from "./workspace-tabs";
import { useToast } from "./toast";
import styles from "./paddle-stack.module.css";

const sessionHours = (session: Pick<StackSession, "start_hour" | "end_hour">) =>
  `${formatHour(session.start_hour)}–${formatHour(session.end_hour)}`;
const sessionStatus: Record<StackBoard["status"], string> = {
  check_in: "Check-in open",
  playing: "Open play live",
  ending: "Finishing games",
  closed: "Session closed",
};

function useStackBoard(session: string, staff = false, key: string | null = null) {
  const showToast = useToast();
  const [board, setBoard] = useState<StackBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const updating = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(false);

  const read = useCallback(async () => {
    const { data, error } = await createClient().rpc("get_paddle_stack", {
      p_session: session, p_key: key, p_staff: staff,
    });
    if (error) throw error;
    return data as StackBoard | null;
  }, [session, key, staff]);

  useEffect(() => {
    mounted.current = true;
    let stopped = false;
    let reading = false;
    async function refresh() {
      if (reading || updating.current || document.hidden) return;
      reading = true;
      const revision = generation.current;
      try {
        const next = await read();
        if (!stopped && revision === generation.current) {
          setBoard(next);
          setConnectionLost(false);
        }
      } catch {
        if (!stopped && revision === generation.current) setConnectionLost(true);
      } finally {
        if (!stopped && revision === generation.current) setLoading(false);
        reading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [read]);

  async function run(rpc: string, args: Record<string, unknown>) {
    if (updating.current) return null;
    updating.current = true;
    const revision = ++generation.current;
    setBusy(true);
    setError("");
    let result: { data: unknown } | null = null;
    try {
      const { data, error } = await createClient().rpc(rpc, { p_session: session, ...args });
      if (error) throw error;
      result = { data };
    } catch (error) {
      if (mounted.current) setError(stackError(error, "We couldn’t confirm the update. Check the board before trying again."));
    }
    try {
      const next = await read();
      if (mounted.current && revision === generation.current) {
        setBoard(next);
        setConnectionLost(false);
      }
    } catch {
      if (mounted.current) setConnectionLost(true);
    } finally {
      updating.current = false;
      if (mounted.current) setBusy(false);
    }
    return result;
  }

  const score = async (game: StackGame, action: ScoreAction) => {
    const result = await run("paddle_stack_score", {
      p_game: game.id, p_revision: game.revision, p_action: action, p_key: key,
    });
    if (result && action === "finish") showToast("Final score saved.");
    return result;
  };
  return { board, loading, connectionLost, busy, error, clearError: () => setError(""), run, score };
}

function StackFeedback({ loading, connectionLost, error }: Pick<
  ReturnType<typeof useStackBoard>, "loading" | "connectionLost" | "error"
>) {
  return <>
    {loading && <p role="status">Loading the live board…</p>}
    {connectionLost && <p className="notice" role="status">Live updates are paused. Reconnecting…</p>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </>;
}

function BoardHeading({ board }: { board: StackBoard }) {
  return (
    <div className={styles.boardHeading}>
      <div>
        <h2>{sessionHours(board)}</h2>
        <p>{formatDate(board.play_date)} · Philippine time</p>
      </div>
      <span className={styles.status}>{sessionStatus[board.status]}</span>
    </div>
  );
}

function PlayerOrder({
  waiting,
  nextPlayers,
  openingShufflePending,
  actions,
  playerStats,
  dropProps,
  dropBefore,
  liftedPlayer,
  dragHandle,
  queueHint,
  touchHint,
}: {
  waiting: StackPlayer[];
  nextPlayers?: string[];
  openingShufflePending?: boolean;
  actions?: (player: StackPlayer) => React.ReactNode;
  playerStats?: StackBoard["player_stats"];
  dropProps?: HTMLAttributes<HTMLElement>;
  dropBefore?: string | null;
  liftedPlayer?: string;
  dragHandle?: (player: StackPlayer) => ReactNode;
  queueHint?: string;
  touchHint?: string;
}) {
  const next = new Set(openingShufflePending ? [] : nextPlayers ?? waiting.slice(0, 4).map((player) => player.id));
  const queue = (
    <ol className={styles.players}>
      {waiting.map((player, index) => (
        <li key={player.id} className={next.has(player.id) ? styles.nextPlayer : undefined}
          data-queue-player={dropProps ? player.id : undefined} data-insert-before={dropBefore === player.id || undefined}
          data-lifted-player={liftedPlayer === player.id || undefined}>
          {dragHandle?.(player)}
          <span className={styles.position}>{index + 1}</span>
          {playerStats ? <PlayerQueueDetails player={player} stats={playerStats[player.id]} /> : <strong>{player.name}</strong>}
          {next.has(player.id) && <span className="sr-only">Next match</span>}
          {actions?.(player)}
        </li>
      ))}
    </ol>
  );
  return (
    <section className={`panel ${styles.panel}`} aria-label="Waiting queue" {...dropProps}>
      <h2><ListOrdered size={20} aria-hidden="true" /> Up next</h2>
      {actions && <p className={styles.queueNote}>{waiting.length} waiting{playerStats && " · 1 series point per win"}</p>}
      {openingShufflePending && <p className={styles.queueNote}>The first call shuffles everyone waiting.</p>}
      {queueHint && <p className={`${styles.queueNote} ${styles.dragHint}`}>{queueHint}</p>}
      {touchHint && <p className={`${styles.queueNote} ${styles.touchHint}`}>{touchHint}</p>}
      {waiting.length ? (
        actions
          ? <div className={styles.queueScroll} role="region" aria-label="Waiting players" data-queue-scroll tabIndex={0}>{queue}</div>
          : queue
      ) : <p className={styles.muted}>No players are waiting.</p>}
    </section>
  );
}

function PlayerQueueDetails({ player, stats }: { player: StackPlayer; stats?: StackPlayerStats }) {
  const last = stats?.last_match;
  const result = last && (last.points_for > last.points_against ? "Won" : last.points_for < last.points_against ? "Lost" : "Tied");
  const points = stats?.series_points ?? 0;
  return (
    <div className={styles.playerProfile}>
      <div className={styles.playerIdentity}>
        <strong>{player.name}</strong>
        <span className={styles.seriesPoints}>{points} series {points === 1 ? "point" : "points"}</span>
      </div>
      <p className={styles.lastMatch}>
        {last ? <>Last match <span className={styles.matchResult} data-result={result}>{result} {last.points_for}–{last.points_against}</span>
          <span>vs {last.opponents.join(" & ")}</span></> : "No finished matches"}
      </p>
    </div>
  );
}

function SkillOptions() {
  return <>
    <option value="">Unrated</option>
    {Object.entries(stackSkillLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </>;
}

function CourtScore({
  court,
  onScore,
  busy = false,
  children,
}: {
  court: StackCourt;
  onScore?: (game: StackGame, action: ScoreAction) => Promise<unknown>;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  const [confirmGame, setConfirmGame] = useState<string | null>(null);
  const game = court.game;
  const live = game && !game.finished_at;
  const scoring = Boolean(live && onScore);
  const confirmFinish = game?.id === confirmGame;
  return (
    <section className={`panel ${styles.panel} ${styles.court}`}>
      <div className={styles.courtHeading}>
        <h2>{court.name}</h2>
        <span className={styles.status}>{live ? "On court" : court.active ? "Court free" : "Inactive"}</span>
      </div>
      {game ? (
        <>
          <p className={styles.muted}>{live ? "Current game" : "Last final score"}</p>
          <MatchTeams game={game} scoreAction={scoring ? (side) => (
            <button type="button" className="button button-dark"
              aria-label={`Add a point for Team ${side.toUpperCase()} on ${court.name}`}
              disabled={busy || confirmFinish}
              onClick={() => void onScore?.(game, `point_${side}`)}>
              +1 point
            </button>
          ) : undefined} />
          {scoring && (
            <div className={styles.controls}>
              {confirmFinish ? (
                <>
                  <p>Save {game.team_a}–{game.team_b} as the final score?</p>
                  <button className="button button-dark button-small" disabled={busy} onClick={async () => {
                    await onScore?.(game, "finish");
                    setConfirmGame(null);
                  }}>Save final score</button>
                  <button className="button button-small" disabled={busy} onClick={() => setConfirmGame(null)}>Keep playing</button>
                </>
              ) : (
                <>
                  <button className="button button-small" disabled={busy || !game.can_undo}
                    onClick={() => void onScore?.(game, "undo")}>Undo last point</button>
                  <button className="button button-small" disabled={busy} onClick={() => setConfirmGame(game.id)}>Finish game</button>
                </>
              )}
            </div>
          )}
        </>
      ) : <p className={styles.muted}>Waiting for a game.</p>}
      {children}
    </section>
  );
}

function BoardShare({ path, scorekeeper, onClose, closing }: { path: string; scorekeeper: boolean; onClose: () => void; closing: boolean }) {
  const url = new URL(path, window.location.origin).href;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void import("qrcode").then(({ toCanvas }) => {
      if (active && canvas.current) return toCanvas(canvas.current, url, { width: 208, margin: 4 });
    }).catch(() => { if (active) setQrFailed(true); });
    return () => { active = false; };
  }, [url]);
  return (
    <Modal title={scorekeeper ? "Scorekeeper link" : "Player board QR code"} onClose={onClose} closing={closing}>
      <div className={styles.share}>
        <p>{scorekeeper ? "Share this link with the designated scorekeeper for this court." : "Players can scan this code to see scores and who’s up next."}</p>
        {qrFailed ? <p>Use the link below to open the board.</p> :
          <canvas ref={canvas} role="img" aria-label={scorekeeper ? "Scorekeeper QR code" : "Player board QR code"} />}
        <label className="field">
          <span>Link</span>
          <input value={url} readOnly onFocus={(event) => event.target.select()} />
        </label>
        <div className={styles.controls}>
          <button className="button button-dark button-small" onClick={async () => {
            try { await navigator.clipboard.writeText(url); setCopied(true); }
            catch { setCopied(false); }
          }}>
            <Copy size={16} aria-hidden="true" /> {copied ? "Copied" : "Copy link"}
          </button>
          <a href={path} className="button button-small" target="_blank" rel="noreferrer">
            Open link <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
    </Modal>
  );
}

export function PaddleStackStaff({
  sessions: initialSessions,
  initialId,
  canReorderQueue,
}: {
  sessions: StackSession[];
  initialId?: string;
  canReorderQueue: boolean;
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [selection, setSelection] = useState(() => {
    const selected = initialSessions.findIndex((slot) => slot.id === initialId);
    if (selected >= 0) return selected;
    return Math.max(0, initialSessions.findIndex((slot) => !slot.closed_at && !isPastSlot(slot.play_date, slot.end_hour)));
  });
  const showToast = useToast();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const slot = sessions[selection];

  function select(index: number, id: string | null) {
    setSelection(index);
    setError("");
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("session", id);
    else url.searchParams.delete("session");
    window.history.replaceState(null, "", url);
  }

  async function openSession() {
    if (opening || !slot) return;
    setOpening(true);
    setError("");
    try {
      const { data, error } = await createClient().rpc("paddle_stack_open", {
        p_start: slot.start_hour, p_end: slot.end_hour,
      });
      if (error) throw error;
      const id = z.uuid().parse(data);
      setSessions((current) => current.map((session, index) => index === selection ? { ...session, id } : session));
      select(selection, id);
      showToast("Open-play check-in is open.");
    } catch (error) {
      setError(stackError(error, "The session couldn’t be opened. Try again."));
    } finally {
      setOpening(false);
    }
  }

  if (!slot) return <p className="notice">There are no open-play sessions left on today’s schedule.</p>;
  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <label className="field">
          <span>Open-play session</span>
          <select value={selection} disabled={opening} onChange={(event) => {
            const index = Number(event.target.value);
            select(index, sessions[index].id);
          }}>
            {sessions.map((session, index) => (
              <option value={index} key={`${session.play_date}:${session.start_hour}:${session.end_hour}`}>
                {formatDate(session.play_date, { month: "short", day: "numeric" })} · {sessionHours(session)}
              </option>
            ))}
          </select>
        </label>
        {!slot.id && (
          <button className="button button-dark" disabled={opening} onClick={() => void openSession()}>
            {opening ? "Opening…" : "Open check-in"}
          </button>
        )}
      </div>
      {error && <p role="alert" className="error-message">{error}</p>}
      {slot.id ? <StaffBoard session={slot.id} key={slot.id} canReorderQueue={canReorderQueue} /> : (
        <p className="notice">Open check-in to start the queue for this session.</p>
      )}
    </div>
  );
}

type QueueState = "waiting" | "resting";
type QueueDrag = { player: StackPlayer; from: QueueState; expected: string[] };
type QueueDrop = { to: QueueState; before: string | null };

function StaffBoard({ session, canReorderQueue }: { session: string; canReorderQueue: boolean }) {
  const showToast = useToast();
  const state = useStackBoard(session, true);
  const { board, busy, run, score, clearError } = state;
  const [name, setName] = useState("");
  const [skill, setSkill] = useState<StackSkill | "">("");
  const [showRankings, setShowRankings, rankingsClosing] = useAnimatedModal<true>();
  const checkInId = useRef<string | null>(null);
  const [share, setShare, shareClosing] = useAnimatedModal<{ path: string; scorekeeper: boolean }>();
  const [checkoutPlayer, setCheckoutPlayer, checkoutClosing] = useAnimatedModal<StackPlayer>();
  const [confirmClose, setConfirmClose] = useState(false);
  const drag = useRef<QueueDrag | null>(null);
  const [drop, setDrop] = useState<QueueDrop | null>(null);
  async function manage(action: string, args: Record<string, unknown> = {}, confirmation?: string) {
    const result = await run("paddle_stack_manage", { p_action: action, ...args });
    if (result && confirmation) showToast(confirmation);
    return result;
  }

  async function checkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    checkInId.current ??= crypto.randomUUID();
    if (await manage("check_in", {
      p_player: checkInId.current, p_name: name.trim(), ...(skill ? { p_skill: skill } : {}),
    }, `${name.trim()} added to the queue.`)) {
      setName("");
      setSkill("");
      checkInId.current = null;
    }
  }

  const canCheckIn = board?.status === "check_in" || board?.status === "playing";
  const queueEnabled = canCheckIn && !busy && !state.connectionLost;
  const waitingIds = board?.waiting.map((player) => player.id) ?? [];
  async function movePlayer({ player, from, expected }: QueueDrag, { to, before }: QueueDrop) {
    if (await run("paddle_stack_move_player", {
      p_player: player.id, p_from: from, p_to: to, p_before: before, p_expected: expected,
    })) {
      showToast(`${player.name} ${to === "resting" ? "is sitting out." : "was moved in the waiting queue."}`);
    }
  }

  function endDrag() {
    drag.current = null;
    setDrop(null);
  }

  function getDrop(target: Element | null, y: number, to: QueueState): QueueDrop | null {
    const moving = drag.current;
    if (!queueEnabled || !moving) return null;
    if (to === "resting") return moving.from === "waiting" ? { to, before: null } : null;
    if (!canReorderQueue) return moving.from === "resting" ? { to, before: null } : null;

    const row = target?.closest<HTMLElement>("[data-queue-player]");
    const rowId = row?.dataset.queuePlayer;
    if (!row || !rowId) return { to, before: null };

    const bounds = row.getBoundingClientRect();
    const index = waitingIds.indexOf(rowId);
    const before = rowId !== moving.player.id && y < bounds.top + bounds.height / 2
      ? rowId : waitingIds.slice(index + 1).find((id) => id !== moving.player.id) ?? null;
    return { to, before };
  }

  function dropAtPoint(target: Element | null, y: number) {
    const panel = target?.closest<HTMLElement>("[data-queue-state]");
    const to = panel?.dataset.queueState;
    return to === "waiting" || to === "resting" ? getDrop(target, y, to) : null;
  }

  function highlightDrop(next: QueueDrop | null) {
    setDrop((current) => current?.to === next?.to && current?.before === next?.before ? current : next);
  }

  function finishDrag(target: QueueDrop | null) {
    const moving = drag.current;
    endDrag();
    if (!moving || !target) return;
    if (moving.from === "waiting" && target.to === "waiting") {
      const position = moving.expected.indexOf(moving.player.id);
      if (target.before === (moving.expected[position + 1] ?? null)) return;
    }
    void movePlayer(moving, target);
  }

  const { queueRef, lifted } = useQueueLongPress({
    enabled: queueEnabled,
    onLift(row) {
      const from = row.closest<HTMLElement>("[data-queue-state]")?.dataset.queueState;
      if (!queueEnabled || !board || drag.current || (from !== "waiting" && from !== "resting")) return;
      const player = board[from].find(({ id }) => id === row.dataset.queuePlayer);
      if (!player) return;
      drag.current = { player, from, expected: waitingIds };
      return player.name;
    },
    onMove: (target, y) => highlightDrop(dropAtPoint(target, y)),
    onDrop: (target, y) => finishDrag(dropAtPoint(target, y)),
    onCancel: endDrag,
  });

  function queueDropProps(to: QueueState) {
    const fromEvent = (event: DragEvent<HTMLElement>) =>
      getDrop(event.target instanceof Element ? event.target : null, event.clientY, to);
    return {
      "data-queue-state": to,
      "data-queue-target": drop?.to === to || undefined,
      "data-queue-append": (to === "waiting" && drop?.to === to && !drop.before) || undefined,
      onDragOver(event: DragEvent<HTMLElement>) {
        const next = fromEvent(event);
        if (!next) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        highlightDrop(next);
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        setDrop((current) => current?.to === to ? null : current);
      },
      onDrop(event: DragEvent<HTMLElement>) {
        const target = fromEvent(event);
        if (!target) return;
        event.preventDefault();
        finishDrag(target);
      },
    };
  }

  function dragHandle(player: StackPlayer, from: QueueState) {
    if (!canCheckIn) return null;
    return (
      <span className={styles.dragHandle} draggable={queueEnabled} aria-hidden="true" title={`Drag ${player.name}`}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", player.name);
          event.dataTransfer.effectAllowed = "move";
          const row = event.currentTarget.closest("li");
          if (row) event.dataTransfer.setDragImage(row, 18, 18);
          drag.current = { player, from, expected: waitingIds };
        }} onDragEnd={endDrag}>
        <GripVertical size={18} />
      </span>
    );
  }

  if (!board) return <>
    <StackFeedback {...state} />
    {!state.loading && !state.connectionLost && <p className="notice">This session is unavailable.</p>}
  </>;

  const isClosed = board.status === "closed";
  const full = board.capacity !== null && board.checked_in >= board.capacity;
  const nextFour = board.next_players ?? waitingIds.slice(0, 4);
  const liveGame = board.courts.some((court) => court.game && !court.game.finished_at);
  const canCall = (court: StackCourt) => board.status === "playing" && court.active &&
    !state.connectionLost && (!court.game || Boolean(court.game.finished_at));
  const playerActions = (player: StackPlayer, waiting: boolean) => (
    <div className={styles.playerActions}>
      {canCheckIn && board.next_players && (
        <select className={styles.skillSelect} aria-label={`Skill level for ${player.name}`}
          value={player.skill_level ?? ""} disabled={busy || state.connectionLost}
          onChange={(event) => void manage("set_skill", { p_player: player.id, p_skill: event.target.value || null }, "Skill level saved.")}>
          <SkillOptions />
        </select>
      )}
      {(waiting || canCheckIn) && <button className="button button-small" disabled={busy}
        aria-label={`${waiting ? "Sit out" : "Requeue"} ${player.name}`}
        onClick={() => void manage(waiting ? "pause" : "rejoin", { p_player: player.id },
          waiting ? `${player.name} is sitting out.` : `${player.name} returned to the queue.`)}>
        {waiting ? "Sit out" : "Requeue"}
      </button>}
      {waiting && canCheckIn && canReorderQueue && (
        <button type="button" className={`icon-button ${styles.queueAction}`}
          aria-label={`Move ${player.name} to front`} title="Move to front"
          aria-disabled={!queueEnabled || waitingIds[0] === player.id}
          onClick={() => {
            if (queueEnabled && waitingIds[0] !== player.id) {
              void movePlayer({ player, from: "waiting", expected: waitingIds }, { to: "waiting", before: waitingIds[0] });
            }
          }}>
          <ArrowUpToLine size={17} aria-hidden="true" />
        </button>
      )}
      <button type="button" className={`icon-button ${styles.removePlayer}`} disabled={busy || state.connectionLost}
        aria-label={`Check out ${player.name}`} title="Check out player"
        onClick={() => { clearError(); setCheckoutPlayer(player); }}>
        <Trash2 size={17} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <>
      <BoardHeading board={board} />
      <StackFeedback {...state} error={checkoutPlayer ? "" : state.error} />
      <div className={styles.controls}>
        <button className="button button-dark button-small" onClick={() => setShare({ path: playerBoardPath(session), scorekeeper: false })}>
          <QrCode size={17} aria-hidden="true" /> Player board QR
        </button>
        <Link className="button button-small" href={playerBoardPath(session)} target="_blank" rel="noreferrer">
          Open player board <ExternalLink size={15} aria-hidden="true" />
        </Link>
        <button type="button" className="button button-small" aria-haspopup="dialog"
          aria-expanded={Boolean(showRankings && !rankingsClosing)} onClick={() => setShowRankings(true)}>
          <Trophy size={16} aria-hidden="true" /> Rankings
        </button>
        {!isClosed && <button className="button button-small" disabled={busy || liveGame} onClick={() => setConfirmClose(true)}>
          Close session
        </button>}
        {isClosed && board.reopen_closed_at && (
          <button type="button" className="button button-dark button-small" disabled={busy || state.connectionLost}
            onClick={async () => {
              if (await run("paddle_stack_reopen", { p_closed_at: board.reopen_closed_at }))
                showToast("Open-play session reopened.");
            }}>
            {busy ? "Reopening…" : "Reopen session"}
          </button>
        )}
      </div>
      {confirmClose && !isClosed && (
        <div className={styles.controls}>
          <p>Close check-in and the waiting queue for this session?</p>
          <button className="button button-dark button-small" disabled={busy} onClick={async () => {
            await manage("close", {}, "Open-play session closed.");
            setConfirmClose(false);
          }}>Close this session</button>
          <button className="button button-small" disabled={busy} onClick={() => setConfirmClose(false)}>Keep open</button>
        </div>
      )}
      {canCheckIn && (
        <form onSubmit={checkIn} className={`panel ${styles.panel} ${styles.checkIn}`}>
          <div>
            <h2>Check in a player</h2>
            <p className={styles.muted}>{board.checked_in}{board.capacity !== null ? ` / ${board.capacity}` : ""} checked in{full ? " · Session full" : ""}</p>
          </div>
          <label className="field">
            <span>Display name</span>
            <input placeholder="First name or nickname" value={name} maxLength={40} minLength={2} required
              disabled={busy || full} onChange={(event) => {
                setName(event.target.value);
                checkInId.current = null;
              }} />
          </label>
          {board.next_players && <label className="field">
            <span>Skill level</span>
            <select value={skill} disabled={busy || full} onChange={(event) => {
              setSkill(event.target.value as StackSkill | "");
              checkInId.current = null;
            }}>
              <SkillOptions />
            </select>
          </label>}
          <button className="button button-dark" disabled={busy || full || name.trim().length < 2}>
            <UserPlus size={17} aria-hidden="true" /> Add to queue
          </button>
        </form>
      )}
      <div className={styles.courts}>
        {board.courts.map((court) => (
          <CourtScore key={court.id} court={court} busy={busy || state.connectionLost} onScore={isClosed ? undefined : score}>
            {!isClosed && (
              <div className={styles.controls}>
                <button className="button button-dark button-small"
                  disabled={busy || !canCall(court) || nextFour.length < 4}
                  onClick={() => void manage("call", { p_court: court.id, p_expected: nextFour }, `Next four called to ${court.name}.`)}>
                  Call next 4
                </button>
                <button className="button button-small" disabled={busy || !court.active} onClick={async () => {
                  const result = await manage("assign", { p_court: court.id });
                  if (typeof result?.data === "string")
                    setShare({ path: `${playerBoardPath(session)}#score=${result.data}`, scorekeeper: true });
                }}>{court.has_scorekeeper ? "Replace scorer link" : "Assign scorekeeper"}</button>
                {court.has_scorekeeper && <button className="button button-small" disabled={busy}
                  onClick={() => void manage("revoke", { p_court: court.id }, "Scorekeeper link revoked.")}>Revoke scorer link</button>}
              </div>
            )}
          </CourtScore>
        ))}
      </div>
      {!isClosed && (
        <div className={styles.queues} ref={queueRef} data-queue-press={queueEnabled || undefined}>
          <PlayerOrder waiting={board.waiting} nextPlayers={nextFour} openingShufflePending={board.opening_shuffle_pending}
            playerStats={board.player_stats}
            actions={(player) => playerActions(player, true)}
            dropProps={queueDropProps("waiting")} dropBefore={drop?.to === "waiting" ? drop.before : null}
            liftedPlayer={lifted?.id}
            dragHandle={(player) => dragHandle(player, "waiting")}
            queueHint={canCheckIn ? (canReorderQueue
              ? "Drag the grip or hold a row to move a player."
              : "Drag the grip or hold a row to move a player between cards.") : undefined}
            touchHint={canCheckIn ? (canReorderQueue
              ? "Touch and hold a row to move it."
              : "Touch and hold a row to move it between cards.") : undefined} />
          <section className={`panel ${styles.panel}`} aria-label="Sitting out" {...queueDropProps("resting")}>
            <h2>Sitting out</h2>
            {board.resting.length ? (
              <div className={styles.queueScroll} role="region" aria-label="Players sitting out" data-queue-scroll tabIndex={0}>
                <ul className={styles.players}>
                  {board.resting.map((player) => <li key={player.id} data-queue-player={player.id}
                    data-lifted-player={lifted?.id === player.id || undefined}>
                    {dragHandle(player, "resting")}<strong>{player.name}</strong>{playerActions(player, false)}
                  </li>)}
                </ul>
              </div>
            ) : <p className={styles.muted}>No players are sitting out.</p>}
          </section>
          {lifted && createPortal(
            <div className={styles.liftedRow} aria-hidden="true"
              style={{ left: `clamp(7rem, ${lifted.x}px, calc(100vw - 7rem))`, top: Math.max(54, lifted.y) }}>
              <GripVertical size={17} /> {lifted.name}
            </div>, document.body,
          )}
        </div>
      )}
      {board.results.length > 0 && (
        <section className={`panel ${styles.panel}`}>
          <h2>Recent results</h2>
          <ul className={styles.results}>
            {board.results.map((game) => (
              <li key={game.id}>
                <span>{game.court_name}</span>
                <span>{game.players.slice(0, 2).join(" & ")}</span>
                <strong>{game.team_a}–{game.team_b}</strong>
                <span>{game.players.slice(2).join(" & ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {showRankings && (
        <Modal title="Session rankings" className={styles.rankingsPanel} placement="right" closing={rankingsClosing}
          headerDetails={
            <div className={styles.rankingsSession}>
              <span>
                <time dateTime={board.play_date}>{formatDate(board.play_date, { month: "short", day: "numeric" })}</time>
                {" · "}{sessionHours(board)}
              </span>
              <span className={styles.rankingsStatus} data-status={state.connectionLost ? undefined : board.status}>
                {state.connectionLost ? "Reconnecting" : isClosed ? "Final" : board.status === "playing" ? "Live"
                  : board.status === "ending" ? "Finishing games" : "Check-in"}
              </span>
            </div>
          }
          onClose={() => setShowRankings(null)}>
          <div className={styles.rankingsPanelContent} role="region" aria-label="Rankings details" tabIndex={0}>
            {state.connectionLost && <p className="notice" role="status">Showing the last standings while the connection recovers.</p>}
            <PaddleStackRankings rankings={board.rankings} final={isClosed} inPanel />
          </div>
        </Modal>
      )}
      {checkoutPlayer && (
        <Modal title="Check out player?" closing={checkoutClosing} onClose={() => !busy && setCheckoutPlayer(null)}>
          <p>Remove <strong>{checkoutPlayer.name}</strong> from this session’s queue?</p>
          {state.error && <p className="error-message" role="alert">{state.error}</p>}
          <div className={`${styles.controls} ${styles.checkoutActions}`}>
            <button type="button" className="button button-small" disabled={busy || checkoutClosing}
              onClick={() => setCheckoutPlayer(null)}>Cancel</button>
            <button type="button" className={`button button-small ${styles.confirmCheckout}`}
              disabled={busy || checkoutClosing || state.connectionLost || isClosed}
              onClick={async () => {
                if (await manage("leave", { p_player: checkoutPlayer.id }, `${checkoutPlayer.name} checked out.`)) setCheckoutPlayer(null);
              }}>{busy ? "Checking out…" : "Check out player"}</button>
          </div>
        </Modal>
      )}
      {share && <BoardShare {...share} onClose={() => setShare(null)} closing={shareClosing} />}
    </>
  );
}

const liveViews = [
  { id: "matches", label: "Matches" },
  { id: "rankings", label: "Rankings" },
  { id: "queue", label: "Up next" },
] as const;

export function PaddleStackLive({ session, initialView }: { session: string; initialView: "matches" | "rankings" }) {
  const [scorer, setScorer] = useState<string | null>(null);
  const [scorerRequested, setScorerRequested] = useState(false);
  useEffect(() => {
    function readHash() {
      const key = new URLSearchParams(window.location.hash.slice(1)).get("score");
      const valid = z.uuid().safeParse(key);
      setScorer(valid.success ? valid.data : null);
      setScorerRequested(key !== null);
    }
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  return <LiveBoard session={session} scorer={scorer} scorerRequested={scorerRequested} initialView={initialView} key={scorer ?? session} />;
}

function LiveBoard({ session, scorer, scorerRequested, initialView }: {
  session: string;
  scorer: string | null;
  scorerRequested: boolean;
  initialView: "matches" | "rankings";
}) {
  const [view, setView] = useState<(typeof liveViews)[number]["id"]>(initialView);
  const state = useStackBoard(session, false, scorer);
  const { board, busy, score } = state;
  return (
    <div className={styles.stack}>
      <header className={styles.liveHeader}>
        <h1>Open Play Live Board</h1>
        {board && <BoardHeading board={board} />}
      </header>
      <StackFeedback {...state} />
      {!board ? (!state.loading && !state.connectionLost && <p className="notice">This live board has expired or is unavailable.</p>) : (
        <>
          {scorerRequested && (
            <p className="notice" role="status">
              {board.score_court === null
                ? "This scorekeeper link has expired. Ask staff for a new one."
                : `You’re keeping score for ${board.courts.find((court) => court.id === board.score_court)?.name}.`}
            </p>
          )}
          <div className={styles.liveViews}>
            <WorkspaceTabs id="live-board" label="Session views" items={liveViews} value={view} onChange={setView} />
          </div>
          <div role="tabpanel" id="live-board-panel-matches" aria-labelledby="live-board-tab-matches"
            hidden={view !== "matches"} tabIndex={0}>
            <div className={styles.courts}>
              {board.courts.map((court) => (
                <CourtScore key={court.id} court={court} busy={busy || state.connectionLost}
                  onScore={court.id === board.score_court ? score : undefined} />
              ))}
            </div>
          </div>
          <div role="tabpanel" id="live-board-panel-rankings" aria-labelledby="live-board-tab-rankings"
            hidden={view !== "rankings"} tabIndex={0}>
            <PaddleStackRankings rankings={board.rankings} final={board.status === "closed"} />
          </div>
          <div role="tabpanel" id="live-board-panel-queue" aria-labelledby="live-board-tab-queue"
            hidden={view !== "queue"} tabIndex={0}>
            {board.status === "check_in" || board.status === "playing" ? (
              <PlayerOrder waiting={board.waiting} nextPlayers={board.next_players}
                openingShufflePending={board.opening_shuffle_pending} />
            ) : <p className="notice">The queue is closed for this session.</p>}
          </div>
        </>
      )}
    </div>
  );
}
