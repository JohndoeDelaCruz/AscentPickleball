"use client";

import { lazy, memo, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import type { AceScene } from "./ace-art";
import styles from "./ace.module.css";

export type { AceScene };

// A failed decorative asset must never interrupt booking or scoring.
const AceArt = lazy<ComponentType<{ scene: AceScene }>>(() =>
  import("./ace-art").catch(() => ({ default: () => null }))
);

export function AceGreeting() {
  const [scene, setScene] = useState<AceScene>("wave");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const hour = (new Date().getUTCHours() + 8) % 24;
      setScene(hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening");
    }, 2400);
    return () => window.clearTimeout(timer);
  }, []);
  return <Ace scene={scene} size={62} />;
}

const priority = 'dialog[open], [role="dialog"], [role="status"]';
const watched = new Map<HTMLElement, () => void>();
const visible = new Set<HTMLElement>();
let observer: IntersectionObserver | undefined;
let motion: MediaQueryList | undefined;
let rotate: number | undefined;

// One observer for all cards. When several courts are on screen they take
// turns. Newly visible dialogs and confirmations get the first available turn.
function updateMotion() {
  window.clearTimeout(rotate);
  const active = document.hidden || motion?.matches ? [] : Array.from(visible);
  const foreground = active.filter(node => node.closest(priority));
  const playing = foreground.length ? foreground : active;
  for (const node of watched.keys()) {
    node.toggleAttribute("data-running", node === playing[0] || node === playing[1]);
  }
  if (playing.length > 2) {
    rotate = window.setTimeout(() => {
      visible.delete(playing[0]);
      visible.add(playing[0]);
      updateMotion();
    }, 7200);
  }
}

function observe(node: HTMLElement, reveal: () => void) {
  if (typeof IntersectionObserver === "undefined") {
    reveal();
    return;
  }
  if (!observer) {
    motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateMotion);
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        if (!watched.has(target)) continue;
        if (entry.isIntersecting) {
          watched.get(target)?.();
          visible.add(target);
        } else visible.delete(target);
      }
      updateMotion();
    });
  }
  watched.set(node, reveal);
  observer.observe(node);
  return () => {
    observer?.unobserve(node);
    visible.delete(node);
    watched.delete(node);
    if (!watched.size) {
      observer?.disconnect();
      observer = undefined;
      motion?.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateMotion);
    }
    updateMotion();
  };
}

export const Ace = memo(function Ace({ scene, size = 72 }: { scene: AceScene; size?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => observe(ref.current!, () => setSeen(true)), []);

  return (
    <span className={styles.ace} ref={ref} data-ace={scene} aria-hidden="true" style={{ width: size }}>
      {seen && <Suspense fallback={null}><AceArt scene={scene} /></Suspense>}
    </span>
  );
});
