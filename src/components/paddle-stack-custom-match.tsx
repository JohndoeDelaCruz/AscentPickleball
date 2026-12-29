"use client";

import { useState } from "react";
import type { StackPlayer } from "@/lib/paddle-stack";
import { Swords } from "lucide-react";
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
  const waitingIds = new Set(waiting.map(({ id }) => id));
  const changed = lineup.some((id) => id && !waitingIds.has(id));
  const canStart = !busy && !closing && !unavailable && new Set(lineup).size === 4 &&
    lineup.every((id) => waitingIds.has(id));
  const notice = unavailable ?? (changed ? "A selected player is no longer waiting. Choose a replacement."
    : waiting.length < 4 ? "Four players must be waiting to start a match." : undefined);

  return (
    <Modal icon={Swords} title={`Custom match on ${court}`} onClose={onClose} closing={closing}>
      <form className={styles.customMatch} onSubmit={(event) => {
        event.preventDefault();
        if (canStart) void onStart(lineup);
      }}>
        <p className={styles.muted}>Choose two players from the waiting queue for each team.</p>
        <div className={styles.customTeams}>
          {(["A", "B"] as const).map((team, teamIndex) => (
            <fieldset key={team} disabled={busy || closing} className={styles.customTeam}>
              <legend>Team {team}</legend>
              {[0, 1].map((playerIndex) => {
                const slot = teamIndex * 2 + playerIndex;
                return (
                  <label className="field" key={slot}>
                    <span>Player {playerIndex + 1}</span>
                    <select value={waitingIds.has(lineup[slot]) ? lineup[slot] : ""}
                      onChange={(event) => {
                        const id = event.target.value;
                        setLineup((current) => current.map((player, index) => index === slot ? id : player));
                      }}>
                      <option value="">Select player</option>
                      {waiting.map(({ id, name }, position) => (
                        <option key={id} value={id} disabled={lineup.includes(id) && lineup[slot] !== id}>
                          {position + 1}. {name}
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
