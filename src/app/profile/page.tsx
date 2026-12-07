import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, ThumbsUp, Trophy } from "lucide-react";
import { PlayerProfileForm } from "@/components/player-profile-form";
import { formatDate, formatHour } from "@/lib/booking";
import { getCurrentMembership, getSession } from "@/lib/data";
import { membershipStatus } from "@/lib/membership-applications";
import { playerFinalResultsPath } from "@/lib/paddle-stack";
import { getPlayerProfile, getPlayerRecognition } from "@/lib/player-data";
import styles from "@/components/player.module.css";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function PlayerProfilePage() {
  const { user, staff } = await getSession();
  if (!user) redirect("/login?next=/profile");
  if (staff) redirect("/account");

  const [{ profile, available, coverAvailable }, membership, recognition] = await Promise.all([
    getPlayerProfile(user.id), getCurrentMembership(user.id), getPlayerRecognition(true),
  ]);
  const name = user.user_metadata?.full_name;
  const titles = recognition?.titles ?? [];

  return (
    <main id="main" className={styles.profilePage}>
      <PlayerProfileForm name={typeof name === "string" ? name : undefined} joined={user.created_at}
        email={user.email} profile={profile} available={available} coverAvailable={coverAvailable}
        membership={membership && membershipStatus(membership)} hasChampionships={titles.length > 0} />
      {titles.length > 0 && (
        <section className={styles.panel} id="player-achievements" aria-labelledby="player-achievements-heading">
          <div className={styles.achievementHeading}>
            <h2 id="player-achievements-heading">Recent achievements</h2>
            {recognition?.total_kudos !== undefined && (
              <span className={styles.kudosReceived}><ThumbsUp size={15} aria-hidden="true" />
                <strong>{recognition.total_kudos}</strong> kudos received</span>
            )}
          </div>
          <ul className={styles.achievements}>
            {titles.map(({ session_id, play_date, start_hour, end_hour, kudos_received }) => (
              <li key={session_id}>
                <Link href={playerFinalResultsPath(session_id)} prefetch={false}>
                  <span className={styles.achievementIcon}><Trophy size={18} aria-hidden="true" /></span>
                  <span><strong>Session champion</strong>
                    <small>{formatDate(play_date)} · {formatHour(start_hour)}–{formatHour(end_hour)}</small>
                    {kudos_received !== undefined && <small>{kudos_received} kudos received</small>}
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
