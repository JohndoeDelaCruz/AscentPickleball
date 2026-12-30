import { CardParticles } from "../card-particles";
import Link from "next/link";
import { useState } from "react";
import { Check, ChevronLeft, Trophy } from "lucide-react";
import { achievements, categories, groups, highlights, upcoming, type Achievement } from "@/lib/achievements";
import type { RecordStats } from "@/lib/ascent-club";
import { Medal } from "./achievement-preview";
import s from "./achievements.module.css";

const pageSize = 12;
const statuses = ["All", "Earned", "Locked"] as const;
const number = (n: number) => n.toLocaleString("en-US");
function progress(item: Achievement) {
  if (item.unavailable) return "Unavailable";
  if (item.category === "minutes" && item.goal % 60 === 0) {
    const hours = Math.floor(item.count / 60);
    const minutes = item.count % 60;
    const elapsed = [hours ? hours + "h" : "", minutes || !hours ? minutes + "m" : ""]
      .filter(Boolean)
      .join(" ");
    return elapsed + " / " + number(item.goal / 60) + "h";
  }
  return number(item.count) + " / " + number(item.goal);
}

export function AchievementCollection({ stats }: { stats: RecordStats }) {
  const [status, select] = useState<(typeof statuses)[number]>("All");
  const [group, filter] = useState("");
  const [limit, show] = useState(pageSize);
  const all = achievements(stats);
  const earned = all.filter((item) => item.earned);
  const next = upcoming(all);
  const first = next[0];
  const partial = all.some((item) => item.unavailable);
  const selected = all.filter((item) => !group || item.category === group);
  const matching = selected.filter(
    (item) => status === "All" || (status === "Earned" ? item.earned : !item.earned && !item.unavailable),
  );
  const featured = group ? [] : highlights(earned);
  const priority = group
    ? []
    : status === "Locked"
      ? next
      : status === "Earned"
        ? featured
        : [...featured, ...next];
  const results = [...priority, ...matching.filter((item) => !priority.includes(item))];
  return (
    <div className={s.gallery}>
      <Link className={s.back} href="/club?view=player">
        <ChevronLeft size={16} /> Player card
      </Link>
      <section className={s.hero}>
        <CardParticles />
        <div>
          <h2>Achievements</h2>
          <strong>
            {earned.length}
            <span> / {all.length} earned</span>
          </strong>
          <progress max={all.length} value={earned.length} aria-label="Total earned" />
        </div>
        <div className={s.next}>
          <Trophy size={32} aria-hidden="true" />
          {first ? (
            <div>
              <small>Next up</small>
              <b>{first.label}</b>
              <span>
                {first.requirement} · {progress(first)}
              </span>
            </div>
          ) : (
            <div>
              <b>{partial ? "Results incomplete" : "Collection complete"}</b>
              <span>{partial ? "Refresh to see missing results." : "You’ve earned every badge."}</span>
            </div>
          )}
        </div>
      </section>
      <div className={s.controls}>
        <div role="group" aria-label="Achievement status">
          {statuses.map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={label === status}
              onClick={() => {
                select(label);
                show(pageSize);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Achievement category"
          value={group}
          onChange={(e) => {
            filter(e.target.value);
            show(pageSize);
          }}
        >
          <option value="">All categories</option>
          {categories.map((key) => (
            <option key={key} value={key}>
              {groups[key]}
            </option>
          ))}
        </select>
      </div>
      {partial && <p role="alert">Some results are unavailable. Refresh to update titles and kudos.</p>}
      <div className={s.meta}>
        <span role="status">
          {results.length
            ? Math.min(limit, results.length) + " of " + results.length + " shown"
            : status === "Earned"
              ? "No badges earned here yet."
              : partial
                ? "No progress available here."
                : "All earned in this category."}
        </span>
        <details>
          <summary>How to earn badges</summary>
          <p>
            Play scored Paddle Stack games linked to your account. Each day counts once, even with multiple
            sessions. Court time uses recorded game minutes. Streaks count consecutive wins. Partnerships use
            your most frequent teammate. Titles and kudos come from finalized sessions.
          </p>
        </details>
      </div>
      <ul className={s.grid}>
        {results.slice(0, limit).map((item) => (
          <li key={item.id} data-earned={item.earned}>
            <Medal item={item} />
            <div className={s.description}>
              <strong>{item.label}</strong>
              <small>{item.requirement}</small>
            </div>
            {item.earned ? (
              <span className={s.earned}>
                <Check size={14} /> Earned
              </span>
            ) : (
              <div className={s.meter}>
                <span>{progress(item)}</span>
                {!item.unavailable && <progress aria-label={item.label} max={item.goal} value={item.count} />}
              </div>
            )}
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button type="button" className={s.more} onClick={() => show(limit + pageSize)}>
          Show {Math.min(pageSize, results.length - limit)} more
        </button>
      )}
    </div>
  );
}
