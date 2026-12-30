import { CardParticles } from "./card-particles";
import { GameWin, Elapsed } from "./court-moments";
import { Ace } from "@/components/ace";
import type { ReactNode } from "react";
import { LockKeyhole, Trophy } from "lucide-react";
import type { StackCourt } from "@/lib/paddle-stack";
import styles from "./paddle-scoreboard.module.css";

export function PickleballMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80" width="72" height="72" fill="none">
      <circle cx="40" cy="40" r="35" fill="#ccfa65" />
      <path d="M12 59A35 35 0 0 0 67 17C73 43 51 69 12 59Z" fill="#a4db48" />
      <g fill="#163f31">
        <circle cx="33" cy="32" r="5.6" /><circle cx="52" cy="43" r="5.3" />
        <circle cx="28" cy="53" r="4.8" /><circle cx="52" cy="21" r="4.4" />
        <ellipse cx="15" cy="36" rx="3" ry="5" /><ellipse cx="44" cy="65" rx="5" ry="3" />
        <ellipse cx="31" cy="13" rx="5" ry="2.6" transform="rotate(-18 31 13)" />
        <ellipse cx="67" cy="32" rx="2.4" ry="4.6" transform="rotate(-22 67 32)" />
        <ellipse cx="64" cy="55" rx="2.6" ry="4.8" transform="rotate(33 64 55)" />
      </g>
    </svg>
  );
}

export function PaddleScoreboard({ court, scoreAction, monitor = false }: {
  court: StackCourt;
  scoreAction?: (side: "a" | "b") => ReactNode;
  monitor?: boolean;
}) {
  const { game } = court;
  const live = game && !game.finished_at;
  const Heading = monitor ? "h3" : "h2";
  return (
    <div className={styles.board} data-monitor={monitor || undefined}>
      <CardParticles variant="badge" />
      <GameWin game={game}/>
      <header className={styles.heading}>
        <Heading>
          <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
            <rect x="1.5" y="5" width="21" height="14" rx="2" />
            <path d="M8 5v14M16 5v14M12 3v18M2 12h6m8 0h6" />
          </svg>
          {court.name}
        </Heading>
        {game && <Ace scene={live ? "rally" : "highFive"} size={84} />}
        <span className={styles.status} data-live={live || undefined}>
          {live ? "Live" : !court.active ? "Inactive" : "Court free"}
          {game && <Elapsed start={game.started_at} end={game.finished_at}/>}
        </span>
      </header>
      {game ? (
        <div className={styles.teams}>
          {(["a", "b"] as const).map((side, index) => {
            const score = game[`team_${side}`];
            const leading = score > game[side === "a" ? "team_b" : "team_a"];
            const label = `Team ${side.toUpperCase()}`;
            return (
              <div className={styles.team} key={side} data-leading={leading || undefined}>
                <span className={styles.teamName}>
                  {leading && !live && <Trophy size={14} aria-label="Winner" />}
                  {live && game.buddy_teams?.includes(side) && <LockKeyhole size={14} aria-label="Locked buddies" />}
                  {label}
                </span>
                <strong className={styles.score} aria-label={`${label} score ${score}`}>
                  <span key={`${game.id}-${score}`}>{score}</span>
                </strong>
                <p>{game.players.slice(index * 2, index * 2 + 2).join(" & ")}</p>
                {scoreAction?.(side)}
              </div>
            );
          })}
          <div className={styles.divider}>{live ? <span aria-hidden="true">VS</span> : <span>Final</span>}</div>
        </div>
      ) : (
        <div className={styles.empty}>
          {court.active ? <Ace scene="practice" size={96} /> : <PickleballMark />}
          <strong>{court.active ? "Ready for the next game" : "Court inactive"}</strong>
        </div>
      )}
    </div>
  );
}
