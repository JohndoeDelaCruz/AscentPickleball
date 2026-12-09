import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { PaddleStackRankings } from "@/components/paddle-stack-rankings";
import styles from "@/components/paddle-stack.module.css";
import { formatDate, formatHour } from "@/lib/booking";
import type { StackFinalResults } from "@/lib/paddle-stack";
import { playerOpenPlayPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";
import archiveStyles from "@/app/open-play/open-play.module.css";

export const metadata: Metadata = {
  title: "Open Play Results",
  robots: { index: false, follow: false },
};

export default async function OpenPlayResults({ params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  if (!z.uuid().safeParse(session).success) notFound();
  const db = await createClient();
  const { data, error } = await db.rpc("paddle_stack_final_results", { p_session: session });
  if (error) return (
    <main id="main" className={`container ${styles.publicBoard}`}>
      <p className="error-message" role="alert">Results couldn’t be loaded. Refresh to try again.</p>
    </main>
  );
  if (!data) notFound();
  const { player_avatars: playerAvatars, profile_player_ids: profilePlayerIds, matches, ...results } = data as StackFinalResults;

  return (
    <main id="main" className={`container ${styles.publicBoard} ${styles.stack}`}>
      <header className={styles.liveHeader}>
        <Link href={playerOpenPlayPath} className={archiveStyles.back}>
          <ChevronLeft size={18} aria-hidden="true" /> Session history
        </Link>
        <h1>Open play results</h1>
        <div className={styles.boardHeading}>
          <p>{formatDate(results.play_date)} · {formatHour(results.start_hour)}–{formatHour(results.end_hour)}</p>
        </div>
      </header>
      <PaddleStackRankings rankings={results.rankings} final session={session} finalResults={results}
        playerAvatars={playerAvatars} profilePlayerIds={profilePlayerIds} />
      {matches && matches.length > 0 && (
        <section className={archiveStyles.group} aria-labelledby="final-match-scores">
          <h2 id="final-match-scores">Match scores</h2>
          <ol className={archiveStyles.list} role="list">
            {matches.map(({ id, court_name, players, team_a, team_b }) => (
              <li key={id} className={archiveStyles.scoreCard}>
                <p>{court_name}</p>
                <div data-winner={team_a > team_b || undefined}>
                  <span>{players.slice(0, 2).join(" & ")}</span><strong>{team_a}</strong>
                </div>
                <div data-winner={team_b > team_a || undefined}>
                  <span>{players.slice(2).join(" & ")}</span><strong>{team_b}</strong>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
