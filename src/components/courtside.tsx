"use client";

import { lazy, memo, Suspense, type ComponentType, type ReactNode } from "react";
import { useAceVisibility } from "./ace";
import styles from "./courtside.module.css";

const phrases = {
  waiting: "Almost there!",
  next: "Let’s go!",
  playing: "Nice shot!",
  resting: "Water break!",
  winner: "We did it!",
  evening: "See you soon!",
} as const;

type PlayerScene = keyof typeof phrases;
type GreetingScene = "morning" | "afternoon" | "evening";
export type CourtsideScene = PlayerScene | GreetingScene;

const Art = lazy<ComponentType<{ scene: CourtsideScene; portrait?: boolean }>>(() =>
  import("./courtside-art").catch(() => ({ default: () => null }))
);

export const AcePortrait = memo(function AcePortrait({ scene }: { scene: CourtsideScene }) {
  const { ref, seen } = useAceVisibility<HTMLDivElement>();
  return <div ref={ref} className={styles.portrait} data-courtside={scene} data-ace={scene} aria-hidden="true">
    {seen && <Suspense fallback={null}><Art scene={scene} portrait /></Suspense>}
  </div>;
});

const Scene = memo(function Scene({ scene, badge, phrase }: {
  scene: PlayerScene;
  badge: string;
  phrase?: string;
}) {
  const { ref, seen } = useAceVisibility<HTMLDivElement>();
  return <div ref={ref} className={styles.scene} data-courtside={scene} data-ace={scene} aria-hidden="true">
    {seen && <Suspense fallback={null}><Art scene={scene} /></Suspense>}
    <span className={styles.badge}>{badge}</span>
    <span className={styles.bubble}>{phrase ?? phrases[scene]}</span>
  </div>;
});

export function CourtsideCard({ scene, title, detail, actions, children, phrase, status }: {
  scene: PlayerScene;
  title: ReactNode;
  detail: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  phrase?: string;
  status?: string;
}) {
  const badge = scene === "winner" ? "Final results" : "Open play";
  return <article className={styles.frame} data-status={status} aria-label={badge}>
    <div className={`${styles.card} ${styles.player}`}>
      <Scene scene={scene} badge={badge} phrase={phrase} />
      <div className={styles.copy}>
        <div aria-live={status ? "polite" : undefined} aria-atomic="true">
          <h2 className={styles.title}>{title}</h2>
          <p className={styles.detail}>{detail}</p>
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
        {children}
      </div>
    </div>
  </article>;
}
