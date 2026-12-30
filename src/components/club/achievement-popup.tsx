"use client";

import { CardParticles } from "../card-particles";
import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { collectionPath, type Achievement } from "@/lib/achievements";
import { Medal } from "./achievement-preview";
import s from "./achievement-popup.module.css";

export default function AchievementPopup({
  items,
  dismiss,
  acknowledge,
}: {
  items: Achievement[];
  dismiss: () => void;
  acknowledge: () => void;
}) {
  const [index, pick] = useState(0);
  const [hover, hovered] = useState(false);
  const [focus, focused] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [closing, close] = useState(false);
  const count = items.length;
  const item = items[index];
  const hide = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) dismiss();
    else close(true);
  }, [dismiss]);

  useEffect(() => {
    if (hidden || closing) return;
    const timer = setTimeout(acknowledge, 850);
    return () => clearTimeout(timer);
  }, [acknowledge, hidden, closing]);

  useEffect(() => {
    const visible = () => setHidden(document.hidden);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]"))
        hide();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("keydown", escape);
    };
  }, [hide]);

  useEffect(() => {
    if (closing) {
      const timer = setTimeout(dismiss, 210);
      return () => clearTimeout(timer);
    }
    if (hover || focus || hidden) return;
    const timer = setTimeout(hide, count === 1 ? 7000 : 10000);
    return () => clearTimeout(timer);
  }, [count, index, hover, focus, hidden, closing, dismiss, hide]);

  return (
    <aside
      className={s.popup}
      aria-label="New achievements"
      data-closing={closing}
      onPointerEnter={(e) => hovered(e.pointerType === "mouse")}
      onPointerLeave={() => hovered(false)}
      onFocus={() => focused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focused(false);
      }}
    >
      <div className={s.surface}>
        <CardParticles variant="badge" />
        <div className={s.prize} key={item.id}>
          <div className={s.rays} aria-hidden="true" />
          <div className={s.badge}>
            <Medal item={item} />
          </div>
        </div>
        <div className={s.copy}>
          <div aria-live="polite" aria-atomic="true" role="status">
            <div className={s.kicker}>
              <Sparkles size={14} aria-hidden="true" />
              {count === 1 ? "Achievement unlocked" : count + " badges unlocked"}
            </div>
            <strong>{item.label}</strong>
            <span className={s.goal}>{item.requirement}</span>
          </div>
          <Link href={collectionPath} prefetch={false} onClick={dismiss}>
            View badges <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <button className={s.dismiss} aria-label="Dismiss achievement" type="button" onClick={hide}>
          <X size={18} />
        </button>
        {count > 1 && (
          <div className={s.pager}>
            <button
              aria-label="Previous achievement"
              type="button"
              onClick={() => pick((index + count - 1) % count)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              {index + 1} / {count}
            </span>
            <button aria-label="Next achievement" type="button" onClick={() => pick((index + 1) % count)}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
      <div className={s.burst} aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => {
          const angle = (2 * Math.PI * i) / 18;
          return (
            <i
              key={i}
              style={
                {
                  "--dx": Math.round(Math.cos(angle) * (86 + (i % 4) * 17)) + "px",
                  "--dy": Math.round(Math.sin(angle) * 92) + "px",
                  "--delay": (i % 5) * 34 + "ms",
                  "--spin": (i % 2 ? -1 : 1) * (210 + i * 25) + "deg",
                } as CSSProperties
              }
            />
          );
        })}
      </div>
    </aside>
  );
}
