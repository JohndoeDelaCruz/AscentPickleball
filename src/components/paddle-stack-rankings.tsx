import type { StackRankings } from "@/lib/paddle-stack";
import styles from "./paddle-stack.module.css";

const winRate = new Intl.NumberFormat("en-PH", { style: "percent" });

export function PaddleStackRankings({ rankings, final, showHeading = true }: {
  rankings?: StackRankings;
  final: boolean;
  showHeading?: boolean;
}) {
  return (
    <section className={styles.rankings} aria-label={showHeading ? "Session rankings" : undefined}>
      {(showHeading || rankings) && <header>
        {showHeading && <h3>{final ? "Final rankings" : "Session rankings"}</h3>}
        {rankings && <p className={styles.muted}>
          {final ? "Session complete" : "Updates after each match"} · {rankings.minimum_games} games to qualify
        </p>}
      </header>}
      {!rankings ? (
        <p className={styles.muted}>Rankings are unavailable for this session.</p>
      ) : rankings.players.length === 0 ? (
        <p className={styles.muted}>Rankings appear after the first scored match.</p>
      ) : (
        <div className={styles.rankSheet}>
          <table className={styles.rankTable} aria-label="Session standings">
            <thead>
              <tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Win rate</th></tr>
            </thead>
            <tbody>
              {rankings.players.map((player) => (
                <tr key={player.id} data-top-rank={(player.rank !== null && player.rank <= 3) || undefined}>
                  <td>
                    <span className={styles.rankPlace} aria-hidden={player.rank === null || undefined}>{player.rank ?? "—"}</span>
                    {player.rank === null && <span className="sr-only">Unranked</span>}
                  </td>
                  <th scope="row">
                    <span className={styles.rankedPlayer}>
                      <span className={styles.rankAvatar} aria-hidden="true">
                        {player.name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase()}
                      </span>
                      <span>
                        {player.name}
                        <small>{player.wins}W · {player.losses}L{player.draws > 0 ? ` · ${player.draws}D` : ""} · {player.played} played</small>
                      </span>
                    </span>
                  </th>
                  <td>
                    <strong>{winRate.format(player.wins / player.played)}</strong>
                    <small>
                      {player.rank === null && !final ? (
                        <><span aria-hidden="true">{rankings.minimum_games - player.played} more</span>
                          <span className="sr-only">{rankings.minimum_games - player.played} more games to qualify</span></>
                      ) : `Pts ${player.points_for}–${player.points_against}`}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
