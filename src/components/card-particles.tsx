"use client";

import { useEffect, useRef } from "react";
import type { ParticleStyle } from "@/lib/card-particles";
import styles from "./card-particles.module.css";

export function CardParticles({ variant = "club" }: { variant?: ParticleStyle }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const layer = ref.current;
    if (!layer || !window.IntersectionObserver || !window.ResizeObserver) return;
    // Don't load drawing code during server rendering or for cards below the fold.
    let stop: (() => void) | undefined;
    let active = false;
    const view = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      if (!active) {
        stop?.();
        stop = undefined;
        return;
      }
      void import("./card-motion")
        .then(({ attach }) => {
          if (active && !stop) stop = attach(layer, variant);
        })
        .catch(() => {
          /* Keep the green background if decoration is unavailable. */
        });
    });
    view.observe(layer);
    return () => {
      active = false;
      view.disconnect();
      stop?.();
    };
  }, [variant]);
  return <span ref={ref} className={styles.field} data-particle-layer={variant} aria-hidden="true" />;
}
