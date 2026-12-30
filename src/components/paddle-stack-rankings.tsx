import { CardParticles } from "./card-particles";
import { Ace } from "@/components/ace";
import Link from "next/link";
import type { ReactNode } from "react";
import { Crown, Trophy } from "lucide-react";
import { playerResultProfilePath, type MonthlyLeaderboard, type StackFinalResults, type StackRankings } from "@/lib/paddle-stack";
import panel from "./paddle-rankings-panel.module.css";
import app from "./player-app.module.css";
import styles from "./paddle-stack.module.css";

const winRate = new Intl.NumberFormat("en-PH", { style: "percent" });
type RankedPlayer = StackRankings["players"][number] | (MonthlyLeaderboard["players"][number] & {
  id: string;
  rank: number | null;
});

type Leader = { id: string; name: string; rank: number | null; wins: number; played: number; avatar?: string };

export function Podium({ players, title }: { players: Leader[]; title: string }) {
  const leaders = players.filter(({ rank }) => rank !== null && rank <= 3);
  if (!leaders.length) return null;
  const classic = leaders.length === 3 && leaders.every((player, i) => player.rank === i + 1);
  return (
    <section className={panel.podium} aria-label={title}>
      <CardParticles variant="badge" />
      <h3><Ace scene="trophy" size={60} />{title}</h3>
      <div className={panel.places} data-classic={classic || undefined}>
        {leaders.map(({ id, name, rank, avatar, wins, played }) => (
          <div className={panel.place} key={id} data-place={rank}>
            <span className={panel.portrait} aria-hidden="true">
              {avatar ? <img src={avatar} alt="" width={64} height={64} />
                : name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase()}
              {rank === 1 && <Crown size={21} fill="currentColor" strokeWidth={1.4} />}
            </span>
            <strong>{name}</strong>
            <span>{winRate.format(wins / played)} wins</span>
            <b><span className="sr-only">Rank </span>{rank}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function RankingsRow({ player, avatar, profileHref, minimumGames, final, inPanel }: {
  player: RankedPlayer;
  avatar?: string;
  profileHref?: string;
  minimumGames: number;
  final: boolean;
  inPanel: boolean;
}) {
  const gamesNeeded = minimumGames - player.played;
  const identity = (
    <>
      <span className={avatar ? `${styles.rankAvatar} ${styles.rankPhoto}` : styles.rankAvatar} aria-hidden="true">
        {avatar ? (
          <img src={avatar} alt="" width={36} height={36} loading="lazy" decoding="async" />
        ) : player.name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase()}
      </span>
      <span>
        <span className={styles.rankPlayerName}>{player.name}</span>
        <small>{player.wins}W · {player.losses}L{player.draws > 0 ? ` · ${player.draws}D` : ""} · {player.played} played</small>
      </span>
    </>
  );
  return (
    <tr data-top-rank={player.rank !== null && player.rank <= 3 ? player.rank : undefined}>
      <td>
        <span className={styles.rankPlace} aria-hidden={player.rank === null || undefined}>{player.rank ?? "—"}</span>
        {player.rank === null && <span className="sr-only">Unranked</span>}
      </td>
      <th scope="row">
        {profileHref ? (
          <Link href={profileHref} className={`${styles.rankedPlayer} ${styles.rankProfileLink}`}
            aria-label={`View profile for ${player.name}`}>
            {identity}
          </Link>
        ) : <span className={styles.rankedPlayer}>{identity}</span>}
      </th>
      <td>
        <strong>{winRate.format(player.wins / player.played)}</strong>
        <small>
          {"sessions" in player ? (
            <>{player.sessions} {player.sessions === 1 ? "session" : "sessions"} · <span className={styles.difference}>{player.point_difference > 0 && "+"}{player.point_difference} pts</span></>
          ) : player.rank === null && !final ? (
            <><span aria-hidden="true">{gamesNeeded} {inPanel ? "to qualify" : "more"}</span>
              <span className="sr-only">{gamesNeeded} more {gamesNeeded === 1 ? "game" : "games"} to qualify</span></>
          ) : `Pts ${player.points_for}–${player.points_against}`}
        </small>
      </td>
    </tr>
  );
}

export function RankingsTable({ rankings, playerAvatars, profilePlayerIds, session, final, inPanel, groupUnranked, minimumSessions }: {
  rankings: { players: RankedPlayer[]; minimum_games: number };
  minimumSessions?: number;
  playerAvatars?: StackFinalResults["player_avatars"];
  profilePlayerIds?: string[];
  session?: string;
  final: boolean;
  inPanel: boolean;
  groupUnranked: boolean;
}) {
  const { players, minimum_games: minimumGames } = rankings;
  const profilePlayers = new Set(profilePlayerIds);
  const ranked = groupUnranked ? players.filter((player) => player.rank !== null) : players;
  const unranked = groupUnranked ? players.filter((player) => player.rank === null) : [];
  const renderRow = (player: RankedPlayer) => (
    <RankingsRow key={player.id} player={player} avatar={"sessions" in player ? player.avatar_data ?? player.leader_photo ?? undefined : playerAvatars?.[player.id]}
      profileHref={session && profilePlayers.has(player.id) ? playerResultProfilePath(session, player.id) : undefined}
      minimumGames={minimumGames} final={final} inPanel={inPanel} />
  );
  return (
    <>
      {inPanel && <p className={styles.rankingsSummary}>
        <strong>{ranked.length} of {players.length} ranked</strong>
        <span>{minimumGames} games{minimumSessions && ` across ${minimumSessions} sessions`} to qualify</span>
      </p>}
      <div className={styles.rankSheet}>
        <table className={styles.rankTable} aria-label={minimumSessions ? "Monthly standings" : "Session standings"}>
          <thead>
            <tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Win rate</th></tr>
          </thead>
          {ranked.length > 0 && <tbody>{ranked.map(renderRow)}</tbody>}
          {unranked.length > 0 && <tbody className={styles.qualifyingRows}>
            <tr><th colSpan={3} scope="rowgroup">{final ? "Unranked" : "Still qualifying"}</th></tr>
            {unranked.map(renderRow)}
          </tbody>}
        </table>
      </div>
      {inPanel && ranked.length > 0 && <p className={styles.rankingRule}>
        Ranked by win rate, then wins, then point differential.
      </p>}
    </>
  );
}

export function PaddleStackRankings({ rankings, final, inPanel = false, playerView = false, session, playerAvatars, profilePlayerIds, action }: {
  action?: ReactNode;
  rankings?: StackRankings;
  playerAvatars?: StackFinalResults["player_avatars"];
  profilePlayerIds?: string[];
  final: boolean;
  inPanel?: boolean;
  playerView?: boolean;
  session?: string;
}) {
  const Heading = playerView ? "h2" : "h3";
  return (
    <section className={`${styles.rankings}${playerView ? ` ${styles.playerRankings}` : ""}`} aria-label={inPanel ? undefined : "Session rankings"}>
      {!inPanel && <header>
        <div className={app.groupHeading}>
          <Heading>{final ? playerView ? "Final standings" : "Final rankings" : "Session rankings"}</Heading>
          {action}
        </div>
        {rankings && <p className={styles.muted}>
          {playerView && final ? `${rankings.minimum_games} games to qualify`
            : `${final ? "Session complete" : "Updates after each match"} · ${rankings.minimum_games} games to qualify`}
        </p>}
      </header>}
      {(inPanel || final) && rankings && (
        <Podium players={rankings.players.map(player => ({ ...player, avatar: playerAvatars?.[player.id] }))}
          title={final ? "Final podium" : "Session leaders"} />
      )}
      {!rankings?.players.length ? (
        inPanel || playerView ? <div className={styles.rankingsEmpty}>
          <span><Trophy size={22} aria-hidden="true" /></span>
          <h3>{!rankings ? "Rankings unavailable" : final ? "No scored matches" : "Waiting for the first result"}</h3>
          {rankings && !final && <p>Standings update as staff or scorekeepers save final scores.</p>}
        </div> : <p className={styles.muted}>
          {rankings ? "Rankings appear after the first scored match." : "Rankings are unavailable for this session."}
        </p>
      ) : <RankingsTable rankings={rankings} playerAvatars={playerAvatars} profilePlayerIds={profilePlayerIds}
        session={session} final={final} inPanel={inPanel} groupUnranked={inPanel || playerView} />}
    </section>
  );
}
