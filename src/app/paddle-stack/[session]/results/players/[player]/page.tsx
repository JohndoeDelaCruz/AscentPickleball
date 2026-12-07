import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { PlayerIdentity } from "@/components/player-identity";
import styles from "@/components/player.module.css";
import { playerFinalResultsPath } from "@/lib/paddle-stack";
import { playerProfileSchema } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function OpenPlayPlayerProfile({ params }: { params: Promise<{ session: string; player: string }> }) {
  const { session, player } = await params;
  const uuid = z.uuid();
  if (!uuid.safeParse(session).success || !uuid.safeParse(player).success) notFound();

  const db = await createClient();
  const { data, error } = await db.rpc("paddle_stack_result_profile", { p_session: session, p_player: player });
  if (!error && data === null) notFound();
  const profile = playerProfileSchema.safeParse(data);

  return (
    <main id="main" className={styles.profilePage}>
      <Link href={playerFinalResultsPath(session)} className={`button button-outline button-small ${styles.resultsProfileBack}`}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to results
      </Link>
      {error || !profile.success ? (
        <p className="error-message" role="alert">Player profile couldn’t be loaded. Refresh to try again.</p>
      ) : (
        <div className={styles.resultsProfile}>
          <PlayerIdentity profile={profile.data} showMembership={false} />
        </div>
      )}
    </main>
  );
}
