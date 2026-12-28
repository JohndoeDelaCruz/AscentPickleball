"use client";

import { useEffect, useState } from "react";
import type { StackRankings } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";

export function usePaddleStackAvatars(session: string, rankings?: StackRankings) {
  return usePaddleStackAvatarState(session, rankings).avatars;
}

type AvatarState = { session: string; roster: string; avatars: Record<string, string> };
const emptyAvatars: Record<string, string> = {};

export function usePaddleStackAvatarState(session: string, rankings?: StackRankings) {
  const [loaded, setLoaded] = useState<AvatarState>();
  const avatarRoster = rankings?.players.map(({ id }) => id).sort().join(",");

  useEffect(() => {
    if (!avatarRoster) return;
    const roster = avatarRoster;
    let active: AbortController | undefined;
    let stopped = false;

    async function loadAvatars() {
      if (active || document.hidden) return;
      const controller = new AbortController();
      active = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      let avatars: Record<string, string> | undefined;
      try {
        const { data, error } = await createClient().rpc("paddle_stack_monitor_avatars", { p_session: session })
          .abortSignal(controller.signal);
        if (!error) avatars = data ?? {};
      } catch {
        // The next refresh can retry without interrupting the standings.
      } finally {
        window.clearTimeout(timeout);
        active = undefined;
        if (!stopped) {
          setLoaded(previous => {
            const cached = previous?.session === session ? previous.avatars : emptyAvatars;
            const changed = avatars && (Object.keys(cached).length !== Object.keys(avatars).length ||
              Object.entries(avatars).some(([id, src]) => cached[id] !== src));
            return { session, roster, avatars: avatars && changed ? avatars : cached };
          });
        }
      }
    }

    void loadAvatars();
    const timer = window.setInterval(loadAvatars, 60_000);
    document.addEventListener("visibilitychange", loadAvatars);
    return () => {
      stopped = true;
      active?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", loadAvatars);
    };
  }, [session, avatarRoster]);

  return {
    avatars: loaded?.session === session ? loaded.avatars : emptyAvatars,
    loading: Boolean(avatarRoster && (loaded?.session !== session || loaded.roster !== avatarRoster)),
  };
}
