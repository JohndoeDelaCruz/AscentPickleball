import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlayerProfileForm } from "@/components/player-profile-form";
import { getCurrentMembership, getSession } from "@/lib/data";
import { membershipStatus } from "@/lib/membership-applications";
import { getPlayerProfile } from "@/lib/player-data";
import styles from "@/components/player.module.css";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function PlayerProfilePage() {
  const { user, staff } = await getSession();
  if (!user) redirect("/login?next=/profile");
  if (staff) redirect("/account");

  const [{ profile, available, coverAvailable }, membership] = await Promise.all([
    getPlayerProfile(user.id), getCurrentMembership(user.id),
  ]);
  const name = user.user_metadata?.full_name;

  return (
    <main id="main" className={styles.profilePage}>
      <PlayerProfileForm name={typeof name === "string" ? name : undefined} joined={user.created_at}
        email={user.email} profile={profile} available={available} coverAvailable={coverAvailable}
        membership={membership && membershipStatus(membership)} />
    </main>
  );
}
