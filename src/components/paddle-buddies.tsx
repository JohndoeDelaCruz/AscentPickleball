"use client";

import { CardParticles } from "./card-particles";
import { useState } from "react";
import { Check, ChevronRight, Link2, LockKeyhole, LockKeyholeOpen, Minus, Plus } from "lucide-react";
import type { StackBoard, StackPlayer } from "@/lib/paddle-stack";
import { Modal } from "./modal";
import styles from "./paddle-buddies.module.css";

type Mode = "off" | "limited" | "unlimited";
const modes = { off: "Off", limited: "Limited", unlimited: "Unlimited" } as const;
const states = { playing: "On court", resting: "Sitting out", waiting: "Waiting" };

function pairCount(count: number, limit: number | null) {
  if (limit === 0) return "Off";
  return `${count}${limit === null ? "" : " / " + limit} ${(limit ?? count) === 1 ? "pair" : "pairs"}`;
}

export function BuddyTag({ player, players }: { player: StackPlayer; players: StackPlayer[] }) {
  if (!player.buddy_id) return null;
  const partner = players.find(p => p.id === player.buddy_id);
  return <span className={styles.tag}>
    <LockKeyhole size={12} aria-hidden="true" />
    <span>With {partner?.name ?? "buddy"}</span>
  </span>;
}

export function BuddyControl({ board, onOpen }: { board: StackBoard; onOpen: () => void }) {
  const limit = board.buddy_limit ?? null;
  const count = board.buddy_pairs?.length ?? 0;
  return <button className={styles.banner} type="button" aria-haspopup="dialog" onClick={onOpen}>
    <CardParticles variant="badge" />
    <span className={styles.symbol}><Link2 size={23} aria-hidden="true" /></span>
    <span className={styles.summary}>
      <strong>Buddy Lock</strong>
      <small>{limit === 0 ? "Keep teammates together" : pairCount(count, limit) + " locked"}</small>
    </span>
    <span className={styles.cta}>{limit === 0 ? "Set up" : "Manage"} <ChevronRight size={16} aria-hidden="true" /></span>
  </button>;
}

function Portrait({ player, avatars }: { player?: StackPlayer; avatars: Record<string, string> }) {
  const src = player && avatars[player.id];
  return <span className={styles.portrait} aria-hidden="true" data-empty={!player || undefined}>
    {src ? <img src={src} width={48} height={48} alt="" decoding="async" /> :
      player ? player.name.trim().split(/\s+/).slice(0,2).map(word => Array.from(word)[0]).join("").toUpperCase() :
        <Plus size={22} />}
  </span>;
}

type BuddyChange = { p_action: "configure"; p_limit: number | null; p_expected_limit: number | null }
  | { p_action: "lock" | "unlock"; p_first: string; p_second: string };

export function BuddyDialog({ avatars, board, busy, unavailable, closing, error, onClose, onChange }: {
  avatars:Record<string,string>;
  board: StackBoard;
  busy: boolean;
  unavailable: boolean;
  closing: boolean;
  error: string;
  onClose: () => void;
  onChange: (change: BuddyChange, message: string) => Promise<boolean>;
}) {
  const pairs = board.buddy_pairs ?? [];
  const saved = board.buddy_limit ?? null;
  const [draft, setDraft] = useState<number | null | undefined>();
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const limit = draft === undefined ? saved : draft;
  const mode: Mode = limit === null ? "unlimited" : limit === 0 ? "off" : "limited";
  const changed = limit !== saved;
  const tooLow = limit !== null && pairs.length > limit;
  const disabled = busy || unavailable || closing;
  const options = board.waiting.map((player, index) => ({ ...player, position: index + 1 })).filter(p => !p.buddy_id);
  const selected = [first, second].map(id => options.find(p => p.id === id));
  const complete = selected.every(Boolean) && first !== second;
  const full = saved !== null && pairs.length >= saved;
  const missing = Boolean((first && !selected[0]) || (second && !selected[1]));
  return (
    <Modal title="Buddy Lock" icon={Link2} onClose={onClose} closing={closing} closeDisabled={busy}>
      <div className={styles.settings}>
        <div className={styles.heading}><strong>Session mode</strong><small>{pairCount(pairs.length, saved)}</small></div>
        <div className={styles.modes} role="group" aria-label="Buddy Lock mode">
          {(Object.keys(modes) as Mode[]).map(key =>
            <button key={key} type="button" aria-pressed={mode === key} disabled={disabled}
              onClick={() => setDraft(key === "off" ? 0 : key === "unlimited" ? null : saved || Math.max(2, pairs.length))}>
              {mode === key && <Check size={15} aria-hidden="true" />}{modes[key]}
            </button>)}
        </div>
        {limit !== null && limit > 0 && <div className={styles.heading}>
          <strong>Pair limit</strong>
          <div className={styles.stepper}>
            <button type="button" aria-label="Decrease pair limit" disabled={disabled || limit <= 1} onClick={() => setDraft(limit - 1)}><Minus size={17} /></button>
            <output aria-label="Maximum pairs">{limit}</output>
            <button type="button" aria-label="Increase pair limit" disabled={disabled || limit >= 50000} onClick={() => setDraft(limit + 1)}><Plus size={17} /></button>
          </div>
        </div>}
        {tooLow && <p role="status">Unlock {pairs.length - limit} more {pairs.length - limit === 1 ? "pair" : "pairs"} to apply this setting.</p>}
        {changed && <div className={styles.actions}>
          <button type="button" className="button" disabled={busy} onClick={() => setDraft(undefined)}>Reset</button>
          <button type="button" className="button button-dark" disabled={disabled || tooLow}
            onClick={async () => {
              if (await onChange({ p_action: "configure", p_limit: limit, p_expected_limit: saved },
                limit === 0 ? "Buddy Lock turned off." : "Buddy Lock settings saved.")) setDraft(undefined);
            }}>Save mode</button>
        </div>}
        {!changed && mode === "off" && <p>Choose Limited to cap the number of pairs, or Unlimited to let any two waiting players stay teammates for this session.</p>}
      </div>
      {!changed && saved !== 0 && !full && <form className={styles.composer} onSubmit={async event => {
        event.preventDefault();
        if (!complete || disabled) return;
        if (await onChange({ p_action: "lock", p_first: first, p_second: second },
          `${selected[0]?.name} and ${selected[1]?.name} are locked as teammates.`)) {
          setFirst(""); setSecond("");
        }
      }}>
        <div className={styles.preview}>
          {selected.map((player, index) => <div className={styles.person} key={index}>
            <Portrait player={player} avatars={avatars} />
            <strong>{player?.name ?? `Player ${index + 1}`}</strong>
          </div>)}
          <CardParticles variant="badge" />
          <span key={complete ? "ready" : "empty"} className={styles.link} data-ready={complete || undefined}>
            {complete ? <LockKeyhole size={19} /> : <Link2 size={21} />}
          </span>
        </div>
        {options.length >= 2 ? <>
          <div className={styles.selects}>
            {selected.map((player, index) => (
              <label className="field" key={index}>
                <span>Player {index + 1}</span>
                <select value={player?.id ?? ""} required disabled={disabled} onChange={e => (index ? setSecond : setFirst)(e.target.value)}>
                  <option value="">Select player</option>
                  {options.map(p => <option key={p.id} value={p.id} disabled={p.id === selected[1 - index]?.id}>
                    {p.position}. {p.name}
                  </option>)}
                </select>
              </label>
            ))}
          </div>
          <p>{missing ? "The queue changed. Choose a replacement." : "The pair takes the later queue spot and stays together through shuffles, games and breaks."}</p>
          <button className="button button-dark" type="submit" disabled={disabled || !complete}>
            <LockKeyhole size={17} aria-hidden="true" /> Lock buddies
          </button>
        </> : <p>Two unpaired players must be waiting to create a pair.</p>}
      </form>}
      {unavailable && <p role="status">Pairing is paused while the board reconnects.</p>}
      {error && <p className="error-message" role="alert">{error}</p>}
      {pairs.length > 0 && <section className={styles.pairs}>
        <div className={styles.heading}><strong>Locked buddies</strong>{full && <small>Limit reached</small>}</div>
        <ul>{pairs.map(({ first: a, second: b, state }) => (
          <li key={a.id}>
            <div className={styles.faces}><Portrait player={a} avatars={avatars} /><Portrait player={b} avatars={avatars} /></div>
            <div className={styles.names}><strong>{a.name} &amp; {b.name}</strong><small>{states[state]}</small></div>
            <button type="button" disabled={disabled || state === "playing"} aria-label={`Unlock ${a.name} and ${b.name}`}
              onClick={() => void onChange({ p_action: "unlock", p_first: a.id, p_second: b.id }, "Buddies unlocked.")}>
              <LockKeyholeOpen size={16} aria-hidden="true" /> Unlock
            </button>
          </li>
        ))}</ul>
        <p>Unlock between games. Checking out or closing the session ends the pairing.</p>
      </section>}
    </Modal>
  );
}
