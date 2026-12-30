"use client";

import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { Achievement } from "@/lib/achievements";
import { acknowledgeUnlocks, detectUnlocks } from "@/lib/achievement-unlocks";
import type { RecordStats } from "@/lib/ascent-club";
import { isPaddleStackDisplayPath } from "@/lib/paddle-stack";
import { isPlayerPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/client";

const Popup = lazy(() => import("./achievement-popup"));
type Events = { report: (stats: RecordStats) => void; refresh: () => void };
const Updates = createContext<Events | null>(null);

export function AchievementSnapshot({ stats }: { stats: RecordStats }) {
  const updates = useContext(Updates);
  useEffect(() => {
    updates?.report(stats);
  }, [updates, stats]);
  return null;
}

export function useAchievementRefresh() {
  return useContext(Updates)?.refresh;
}

export function AchievementEvents({ userId, children }: { userId: string; children: ReactNode }) {
  const path = usePathname();
  const enabled = isPlayerPath(path) && !isPaddleStackDisplayPath(path);
  const [items, setItems] = useState<Achievement[]>([]);
  const memory = useRef<string | null>(null);
  const lastRead = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const key = "ascent:achievements:v1:" + userId;
  const storage = useMemo(
    () => ({
      read() {
        try {
          return localStorage.getItem(key) ?? memory.current;
        } catch {
          return memory.current;
        }
      },
      write(value: string) {
        memory.current = value;
        try {
          localStorage.setItem(key, value);
        } catch {
          /* Keep this tab's baseline in memory. */
        }
      },
    }),
    [key],
  );
  const acknowledge = useCallback(() => {
    const previous = storage.read();
    const next = acknowledgeUnlocks(previous, items);
    if (previous !== next) storage.write(next);
  }, [items, storage]);
  const dismiss = useCallback(() => {
    acknowledge();
    setItems([]);
  }, [acknowledge]);

  const report = useCallback(
    (stats: RecordStats) => {
      if (document.hidden) return;
      lastRead.current = Date.now();
      const previous = storage.read();
      const { unlocked, stored } = detectUnlocks(stats, previous);
      if (stored !== previous) storage.write(stored);
      if (unlocked.length)
        setItems((current) => {
          const additions = unlocked.filter((item) => !current.some((c) => c.id === item.id));
          return additions.length ? [...current, ...additions] : current;
        });
    },
    [storage],
  );

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    try {
      const db = createClient();
      const { data: auth } = await db.auth.getSession();
      if (controller.signal.aborted || auth.session?.user.id !== userId) return;
      const [record, recognition] = await Promise.all([
        db.rpc("club_screen", { p_view: "player", p_period: null }).abortSignal(controller.signal),
        db.rpc("paddle_stack_my_recognition", { p_include_titles: true }).abortSignal(controller.signal),
      ]);
      if (!controller.signal.aborted && record.data && !record.error) {
        report({
          ...record.data,
          sessionTitles: recognition.data?.titles?.length,
          kudos: recognition.data?.total_kudos,
        });
      }
    } catch {
      /* A missed check is retried on the next visible refresh. */
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [report, userId]);
  const updates = useMemo(() => ({ report, refresh }), [report, refresh]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return;
    }
    // Home and Player Card usually supply an existing snapshot. Direct visits
    // to other player screens also need a baseline before the first game ends.
    const check = (maxAge: number) => {
      if (!pending.current && Date.now() - lastRead.current >= maxAge) void refresh();
    };
    const resume = () => {
      if (!document.hidden) check(15000);
    };
    const initial = setTimeout(() => check(path.endsWith("/results") ? 0 : 30000), 1200);
    // Catch delayed titles and kudos while the page is open. Never poll hidden tabs.
    const interval = setInterval(() => check(110000), 120000);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
      pending.current?.abort();
      pending.current = null;
    };
  }, [path, enabled, refresh]);

  return (
    <Updates.Provider value={enabled ? updates : null}>
      {children}
      {enabled && items.length > 0 && (
        <Suspense fallback={null}>
          <Popup acknowledge={acknowledge} items={items} dismiss={dismiss} />
        </Suspense>
      )}
    </Updates.Provider>
  );
}
