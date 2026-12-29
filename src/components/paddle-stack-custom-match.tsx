"use client";

import { useState } from "react";
import type { StackPlayer } from "@/lib/paddle-stack";
import { LockKeyhole, Swords } from "lucide-react";
import { Modal } from "./modal";
import styles from "./paddle-stack.module.css";

export function PaddleStackCustomMatch({ court, waiting, busy, closing, unavailable, error, onClose, onStart }: {
  court: string;
  waiting: StackPlayer[];
  busy: boolean;
  closing: boolean;
  unavailable?: string;
  error: string;
  onClose: () => void;
  onStart: (players: string[]) => Promise<void>;
}) {
  const [lineup, setLineup] = useState(["", "", "", ""]);
  const byId = new Map(waiting.map(player => [player.id, player]));
  const changed = lineup.some((id) => id && !byId.has(id));
  const split = lineup.some((id, index) => {
    const buddy = byId.get(id)?.buddy_id;
    return buddy && lineup[index ^ 1] !== buddy;
  });
  const canStart = !split && !busy && !closing && !unavailable && new Set(lineup).size === 4 &&
    lineup.every((id) => byId.has(id));
  const notice = unavailable ?? (changed ? "A selected player is no longer waiting. Choose a replacement."
    : split ? "Locked buddies must play on the same team. Unlock the pair in Buddy Lock to separate them."
    : waiting.length < 4 ? "Four players must be waiting to start a match." : undefined);

  return (
    <Modal icon={Swords} title={`Custom match on ${court}`} onClose={onClose} closing={closing}>
      <form className={styles.customMatch} onSubmit={(event) => {
        event.preventDefault();
        if (canStart) void onStart(lineup);
      }}>
        <p className={styles.muted}>
          {waiting.some(player => player.buddy_id) ? "Choose two players per team. Picking a buddy fills the empty teammate slot."
            : "Choose two players from the waiting queue for each team."}
        </p>
        <div className={styles.customTeams}>
          {(["A", "B"] as const).map((team, teamIndex) => (
            <fieldset key={team} disabled={busy || closing} className={styles.customTeam}>
              <legend>
                Team {team}
                {byId.get(lineup[teamIndex * 2])?.buddy_id === lineup[teamIndex * 2 + 1] &&
                  <span className={styles.teamLock}><LockKeyhole size={12} aria-hidden="true" /> Locked</span>}
              </legend>
              {[0, 1].map((playerIndex) => {
                const slot = teamIndex * 2 + playerIndex;
                return (
                  <label className="field" key={slot}>
                    <span>Player {playerIndex + 1}</span>
                    <select value={byId.has(lineup[slot]) ? lineup[slot] : ""}
                      onChange={(event) => {
                        const id = event.target.value;
                        const buddy = byId.get(id)?.buddy_id;
                        setLineup(current => {
                          const next = [...current];
                          const mateSlot = slot ^ 1;
                          const previousBuddy = byId.get(current[slot])?.buddy_id;
                          if (previousBuddy && previousBuddy === next[mateSlot]) next[mateSlot] = "";
                          next[slot] = id;
                          if (buddy && !next[mateSlot] && !next.includes(buddy)) next[mateSlot] = buddy;
                          return next;
                        });
                      }}>
                      <option value="">Select player</option>
                      {waiting.map(({ id, name, buddy_id }, position) => (
                        <option key={id} value={id} disabled={lineup.includes(id) && lineup[slot] !== id}>
                          {position + 1}. {name}{buddy_id && lineup[slot] !== id && ` · with ${byId.get(buddy_id)?.name ?? "buddy"}`}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className={styles.controls}>
          <button type="button" className="button button-small" disabled={busy || closing} onClick={onClose}>Cancel</button>
          <button type="submit" className="button button-dark button-small" disabled={!canStart}>
            {busy ? "Starting…" : "Start match"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
