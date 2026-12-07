"use client";

import { useRef, useState, type FormEvent } from "react";
import { Search, UserPlus } from "lucide-react";
import { z } from "zod";
import { stackError, stackSkillLabels, type StackBoard, type StackSkill } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import styles from "./paddle-stack.module.css";

const accountSchema = z.object({
  id: z.uuid(),
  full_name: z.string().nullable(),
  email: z.string(),
  skill_level: z.enum(Object.keys(stackSkillLabels) as StackSkill[]).nullable(),
  checked_in: z.boolean(),
  return_queue_number: z.string().nullable(),
});

type Account = z.infer<typeof accountSchema>;
export type StackCheckIn =
  | { account: Account }
  | { name: string; id: string; skill: StackSkill | "" };

export function SkillOptions() {
  return <>
    <option value="">Unrated</option>
    {Object.entries(stackSkillLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </>;
}

export function PaddleStackCheckIn({ board, disabled, onCheckIn }: {
  board: StackBoard;
  disabled: boolean;
  onCheckIn: (player: StackCheckIn) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<"account" | "guest">("account");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Account[] | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [skill, setSkill] = useState<StackSkill | "">("");
  const guestId = useRef<string | null>(null);
  const full = board.capacity !== null && board.checked_in >= board.capacity;
  const locked = disabled || full || searching;

  async function search() {
    if (locked || query.trim().length < 2) return;
    setMatches(null);
    setError("");
    setSearching(true);
    try {
      const { data, error } = await createClient().rpc("paddle_stack_find_accounts", {
        p_session: board.id, p_query: query.trim(),
      });
      if (error) throw error;
      setMatches(z.array(accountSchema).parse(data));
    } catch (error) {
      setError(stackError(error, "Player accounts couldn’t be loaded. Try again."));
    } finally {
      setSearching(false);
    }
  }

  const canSubmit = mode === "account" ? Boolean(account) : name.trim().length >= 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || !canSubmit) return;
    if (mode === "account") {
      if (account && await onCheckIn({ account })) {
        setAccount(null);
        setQuery("");
        setMatches(null);
      }
      return;
    }
    guestId.current ??= crypto.randomUUID();
    if (await onCheckIn({ name: name.trim(), id: guestId.current, skill })) {
      setName("");
      setSkill("");
      guestId.current = null;
    }
  }

  return (
    <form onSubmit={submit} className={`panel ${styles.panel} ${styles.checkIn}`} aria-labelledby="stack-check-in">
      <div className={styles.checkInHeader}>
        <div>
          <h2 id="stack-check-in">Check in a player</h2>
          <p className={styles.muted}>{board.checked_in}{board.capacity !== null ? ` / ${board.capacity}` : ""} checked in{full ? " · Session full" : ""}</p>
        </div>
        <div className={styles.checkInModes} role="group" aria-label="Check-in type">
          <button type="button" aria-pressed={mode === "account"} disabled={locked} onClick={() => setMode("account")}>
            Registered player
          </button>
          <button type="button" aria-pressed={mode === "guest"} disabled={locked} onClick={() => setMode("guest")}>Guest</button>
        </div>
      </div>

      {mode === "account" ? (
        <>
          {account ? (
            <div className={styles.checkInAccount}>
              <div>
                <strong>{account.full_name || "Player"}</strong>
                <span>{account.email} · {account.skill_level ? stackSkillLabels[account.skill_level] : "Unrated"}</span>
              </div>
              <button type="button" className="button button-small" disabled={locked} onClick={() => {
                setAccount(null);
                setMatches(null);
              }}>Change</button>
            </div>
          ) : (
            <div className={styles.checkInSearch}>
              <label className="field">
                <span>Find a player account</span>
                <input type="search" placeholder="Name or full email address" maxLength={254} value={query}
                  disabled={locked} onChange={(event) => {
                    setQuery(event.target.value);
                    setMatches(null);
                    setError("");
                  }} onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void search();
                    }
                  }} />
              </label>
              <button type="button" className="button" disabled={locked || query.trim().length < 2} onClick={() => void search()}>
                <Search size={16} aria-hidden="true" /> {searching ? "Searching…" : "Search"}
              </button>
            </div>
          )}
          {error && <p className="error-message" role="alert">{error}</p>}
          {matches?.length === 0 && <p className={styles.muted} role="status">No confirmed player accounts found.</p>}
          {!account && matches && matches.length > 0 && (
            <ul className={styles.checkInResults} aria-label="Matching player accounts">
              {matches.map((match) => (
                <li key={match.id}>
                  <button type="button" className={`button ${styles.checkInResult}`} disabled={locked || match.checked_in}
                    onClick={() => setAccount(match)}>
                    <strong>{match.full_name || "Player"}</strong>
                    <span>{match.email}</span>
                    {match.checked_in && <small>Already checked in</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className={styles.checkInGuest}>
          <label className="field">
            <span>Display name</span>
            <input placeholder="First name or nickname" value={name} maxLength={40} minLength={2} required
              disabled={locked} onChange={(event) => {
                setName(event.target.value);
                guestId.current = null;
              }} />
          </label>
          {board.next_players && <label className="field">
            <span>Skill level</span>
            <select value={skill} disabled={locked} onChange={(event) => {
              setSkill(event.target.value as StackSkill | "");
              guestId.current = null;
            }}>
              <SkillOptions />
            </select>
          </label>}
        </div>
      )}

      {(mode === "guest" || account) && (
        <button type="submit" className={`button button-dark ${styles.checkInSubmit}`} disabled={locked || !canSubmit}>
          <UserPlus size={17} aria-hidden="true" /> Add to queue
        </button>
      )}
    </form>
  );
}
