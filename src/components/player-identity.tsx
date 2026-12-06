import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, CalendarDays, Pencil } from "lucide-react";
import { TIME_ZONE } from "@/lib/booking";
import { playerHands, playerPhotoSettings, playerProfilePath, playerSkills, type PlayerProfile } from "@/lib/player";
import styles from "./player.module.css";

const joinedDate = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: TIME_ZONE });

export function PlayerIdentity({ name, joined, profile, member, showEdit = false, avatarControl, coverAction }: {
  name: unknown;
  joined: string;
  profile: PlayerProfile;
  member?: boolean;
  showEdit?: boolean;
  avatarControl?: ReactNode;
  coverAction?: ReactNode;
}) {
  const displayName = typeof name === "string" && name.trim() ? name.trim() : "Player";
  const initials = displayName.split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
  const joinedAt = new Date(joined);
  const hasDetails = profile.bio || profile.playing_hand || member;

  return (
    <>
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
          <h1>{displayName}</h1>
          {!Number.isNaN(joinedAt.getTime()) && (
            <div className={styles.joined}>
              <CalendarDays size={15} aria-hidden="true" />
              <time dateTime={joined}>Joined {joinedDate.format(joinedAt)}</time>
            </div>
          )}
          <div className={styles.identityMeta}>
            {profile.nickname && <span>{profile.nickname}</span>}
            {profile.skill_level && <span className={styles.skill}>{playerSkills[profile.skill_level]}</span>}
          </div>
        </div>
      </div>
      {hasDetails && (
        <div className={styles.playerDetails}>
          {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
          {profile.playing_hand && <p className={styles.muted}>{playerHands[profile.playing_hand]}</p>}
          {member && (
            <Link className={styles.memberLink} href="/account#account-membership-heading">
              <BadgeCheck size={16} aria-hidden="true" /> Ascent member <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </>
  );
}
