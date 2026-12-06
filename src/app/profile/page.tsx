import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, LogOut } from "lucide-react";
import { PlayerProfileForm } from "@/components/player-profile-form";
import { PwaInstall } from "@/components/pwa";
import { getCurrentMembership, getSession } from "@/lib/data";
import { membershipStatus } from "@/lib/membership-applications";
import { getPlayerProfile } from "@/lib/player-data";
import { signOutPlayer } from "./actions";
import styles from "@/components/player.module.css";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function PlayerProfilePage({ searchParams }: { searchParams: Promise<{ signout?: string }> }) {
  const { user, staff } = await getSession();
  if (!user) redirect("/login?next=/profile");
  if (staff) redirect("/account");

  const [{ profile, available }, membership, params] = await Promise.all([
    getPlayerProfile(user.id), getCurrentMembership(user.id), searchParams,
  ]);
  const name = user.user_metadata?.full_name;

  return (
    <main id="main" className={styles.profilePage}>
      <PlayerProfileForm name={typeof name === "string" ? name : undefined} joined={user.created_at}
        profile={profile} available={available} member={Boolean(membership && membershipStatus(membership) === "Active")} />
      <PwaInstall />
      <section className={styles.settings} aria-label="Account controls">
        <Link className="button button-small" href="/account">Account settings <ArrowUpRight size={16} aria-hidden="true" /></Link>
        <form action={signOutPlayer}>
          <button className="button button-small" type="submit"><LogOut size={17} aria-hidden="true" /> Sign out</button>
        </form>
        {params.signout === "failed" && <p className="error-message" role="alert">We couldn’t sign you out. Please try again.</p>}
      </section>
    </main>
  );
}
