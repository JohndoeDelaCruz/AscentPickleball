import Link from "next/link";
import {
  ArrowUpRight,
  CalendarCheck,
  Clock3,
  Crown,
  Flame,
  HandHeart,
  Layers,
  LockKeyhole,
  Target,
  Trophy,
  UsersRound,
  Volleyball,
} from "lucide-react";
import { achievements, collectionPath, highlights, upcoming, type Achievement } from "@/lib/achievements";
import type { RecordStats } from "@/lib/ascent-club";
import s from "./achievements.module.css";

const icons = {
  played: Volleyball,
  wins: Trophy,
  streak: Flame,
  visits: CalendarCheck,
  sessions: Layers,
  points: Target,
  minutes: Clock3,
  together: UsersRound,
  sessionTitles: Crown,
  kudos: HandHeart,
};

export function Medal({ item }: { item: Achievement }) {
  const Icon = icons[item.category];
  return (
    <span
      aria-hidden="true"
      className={s.medal}
      data-category={item.category}
      data-tier={item.earned ? item.tier : "locked"}
    >
      <span className={s.face}>
        <Icon size={24} strokeWidth={2.2} />
      </span>
      {!item.earned && (
        <span className={s.lock}>
          <LockKeyhole size={12} />
        </span>
      )}
    </span>
  );
}

export function AchievementPreview({ stats }: { stats?: RecordStats }) {
  const all = stats ? achievements(stats) : [];
  const earned = all.filter((a) => a.earned).length;
  const next = upcoming(all);
  const featured = highlights(all);
  const preview = [
    ...featured,
    ...next.filter((a) => !featured.some((b) => b.category === a.category)),
  ].slice(0, 3);
  return (
    <div className={s.preview}>
      <header>
        <h2>Achievements</h2>
        <Link href={collectionPath} prefetch={false}>
          View all <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </header>
      {all.length > 0 && (
        <>
          <div className={s.counter}>
            <b>
              {earned} / {all.length} earned
            </b>
            <progress value={earned} max={all.length} aria-label="Achievements earned" />
          </div>
          <ul>
            {preview.map((item) => (
              <li key={item.id}>
                <Medal item={item} />
                <strong>{item.label}</strong>
                <small>{item.earned ? "Earned" : item.requirement}</small>
              </li>
            ))}
          </ul>
          {all.some((a) => a.unavailable) && (
            <small>Some results are unavailable. Refresh to try again.</small>
          )}
        </>
      )}
    </div>
  );
}
