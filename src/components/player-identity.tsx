import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, CalendarDays, Pencil } from "lucide-react";
import { TIME_ZONE } from "@/lib/booking";
import { membershipApplyPath, type membershipStatus } from "@/lib/membership-applications";
import { playerAccountPath, playerHands, playerPhotoSettings, playerProfilePath, playerSkills, type PlayerProfile } from "@/lib/player";
import styles from "./player.module.css";

const joinedDate = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: TIME_ZONE });

type MembershipState = ReturnType<typeof membershipStatus>;
const membershipLabels = {
  Expired: "Membership expired",
  "Awaiting payment": "Continue membership payment",
  "Pending verification": "Membership under review",
  "Payment rejected": "Membership payment rejected",
  Refunded: "Membership refunded",
} satisfies Record<Exclude<MembershipState, "Active">, string>;

export function PlayerIdentity({ name, joined, profile, membership, showEdit = false, avatarControl, coverAction }: {
  name: unknown;
  joined: string;
  profile: PlayerProfile;
  membership: MembershipState | null | undefined;
  showEdit?: boolean;
  avatarControl?: ReactNode;
  coverAction?: ReactNode;
}) {
  const accountName = typeof name === "string" ? name.trim() : "";
  const displayName = profile.nickname.trim() || accountName || "Player";
  const accountLabel = accountName.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_]/gu, "");
  const initials = displayName.split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
  const joinedAt = new Date(joined);
  const isMember = membership === "Active";
  const canJoin = membership === null;
  const membershipDetailsHref = `${playerAccountPath}#account-membership-heading`;
  const membershipHref = membership === "Awaiting payment" ? membershipApplyPath
    : canJoin ? "/membership"
    : membership === undefined ? playerAccountPath : membershipDetailsHref;
  const membershipLabel = isMember ? null : membership ? membershipLabels[membership]
    : canJoin ? "Get membership" : "Membership status unavailable";

  return (
    <div className={styles.identity}>
      <div className={styles.cover}>
        {profile.cover_data && <img className={styles.coverPhoto} src={profile.cover_data} alt=""
          width={playerPhotoSettings.cover.width} height={playerPhotoSettings.cover.height} />}
        {coverAction}
      </div>
      <div className={styles.identityActions}>
        <div className={styles.avatarFrame}>
          <span className={styles.avatar} aria-hidden="true">
            {profile.avatar_data ? <img src={profile.avatar_data} alt="" width={78} height={78} /> : initials}
          </span>
          {avatarControl}
        </div>
        {showEdit && (
          <Link href={`${playerProfilePath}#edit-player-profile`} className={styles.edit}>
            <Pencil size={15} aria-hidden="true" /> Edit profile
          </Link>
        )}
      </div>
      <div className={styles.name}>
        <div className={styles.nameLine}>
          <h1>{displayName}</h1>
          {isMember && (
            <Link href={membershipDetailsHref} className={styles.activeMembershipBadge}
              aria-label="View active membership details" title="Active membership">
              <BadgeCheck className={styles.membershipIcon} size={20} aria-hidden="true" />
            </Link>
          )}
        </div>
        {(accountLabel || membershipLabel) && (
          <div className={styles.accountLine}>
            {accountLabel && <p className={styles.accountName}>@{accountLabel}</p>}
            {membershipLabel && (
              <Link href={membershipHref} className={styles.membershipLink}>
                {canJoin && <BadgeCheck className={styles.membershipIcon} size={15} aria-hidden="true" />}
                {membershipLabel}
              </Link>
            )}
          </div>
        )}
        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
        {!Number.isNaN(joinedAt.getTime()) && (
          <div className={styles.joined}>
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={joined}>Joined {joinedDate.format(joinedAt)}</time>
          </div>
        )}
        <div className={styles.identityMeta}>
          {profile.skill_level && <span className={styles.identityBadge}>{playerSkills[profile.skill_level]}</span>}
          {profile.playing_hand && <span className={styles.identityBadge}>{playerHands[profile.playing_hand]}</span>}
        </div>
      </div>
    </div>
  );
}
