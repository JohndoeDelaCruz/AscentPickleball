import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentMembership, getSession } from "@/lib/data";
import { accountRoleLabels } from "@/lib/account-roles";
import { ChangePasswordForm } from "@/components/change-password-form";
import { DeleteOwnAccount } from "@/components/account-deletion";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { MembershipStatus } from "@/components/membership-status";
import { playerProfilePath } from "@/lib/player";
import { signOutPlayer } from "./actions";
import { PlayerSignOutButton } from "./player-sign-out-button";
import styles from "@/components/player.module.css";

export const metadata: Metadata = {
  title: "Account settings",
  robots: { index: false, follow: false },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ signout?: string }> }) {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/account");
  const application = await getCurrentMembership(user.id);
  if (staff) return (
    <>
      <WorkspacePageHeading title="Account settings" />
      <div className="workspace-account-grid">
        <ChangePasswordForm />
        <aside className="console-panel workspace-account-note">
          <h2>Signed-in account</h2>
          <strong>{user.email}</strong>
          <span className="status-pill status-ok workspace-account-role">{role ? accountRoleLabels[role] : "Staff"}</span>
        </aside>
        {application !== undefined && <MembershipStatus application={application} account />}
        <DeleteOwnAccount email={user.email} />
      </div>
    </>
  );
  const { signout } = await searchParams;
  return (
    <main id="main" className={`${styles.profilePage} ${styles.settingsPage}`}>
      <header className={styles.settingsHeader}>
        <Link href={playerProfilePath} className={styles.roundShortcut} aria-label="Back to profile" title="Back to profile">
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <h1>Account settings</h1>
      </header>
      <section className={styles.settingsAccount} aria-labelledby="signed-in-heading">
        <div className={styles.settingsIdentity}>
          <h2 id="signed-in-heading">Signed in as</h2>
          <p>{user.email}</p>
        </div>
        <form action={signOutPlayer}>
          {signout === "failed" && <p className="error-message" role="alert">We couldn’t sign you out. Please try again.</p>}
          <PlayerSignOutButton />
        </form>
      </section>
      {application !== undefined && <MembershipStatus application={application} account />}
      <ChangePasswordForm />
      <DeleteOwnAccount email={user.email} />
    </main>
  );
}
