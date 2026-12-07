import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { z } from "zod";
import { PaddleStackRankings } from "@/components/paddle-stack-rankings";
import styles from "@/components/paddle-stack.module.css";
import { formatDate, formatHour } from "@/lib/booking";
import type { StackFinalResults } from "@/lib/paddle-stack";
import { playerOpenPlayPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";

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
  const { player_avatars: playerAvatars, profile_player_ids: profilePlayerIds, ...results } = data as StackFinalResults;

  return (
    <main id="main" className={`container ${styles.publicBoard} ${styles.stack}`}>
      <header className={styles.liveHeader}>
        <h1>Open play results</h1>
        <div className={styles.boardHeading}>
          <p>{formatDate(results.play_date)} · {formatHour(results.start_hour)}–{formatHour(results.end_hour)}</p>
        </div>
      </header>
      <PaddleStackRankings rankings={results.rankings} final session={session} finalResults={results}
        playerAvatars={playerAvatars} profilePlayerIds={profilePlayerIds} />
      <div><Link href={playerOpenPlayPath} className="button button-small">
        Browse open play <ArrowUpRight size={16} aria-hidden="true" />
      </Link></div>
    </main>
  );
}
