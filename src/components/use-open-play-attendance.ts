"use client";

import { useEffect, useState } from "react";
import { localDate } from "@/lib/booking";
import type { StackBoard, StackSession } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import type { OpenPlayAvailability } from "@/lib/types";

export type Attendance = Pick<StackBoard, "play_date" | "start_hour" | "end_hour" | "checked_in" | "capacity">;
type Audience = "staff" | "player" | "guest";

// Existing installations can read the board while migration 077 rolls out.
async function readBoards(db: ReturnType<typeof createClient>, audience: Audience, date: string, signal: AbortSignal) {
  if (audience === "guest") return [];
  const { data, error } = audience === "staff"
    ? await db.rpc("paddle_stack_sessions").abortSignal(signal)
    : await db.rpc("get_open_play_sessions", { p_date: date }).abortSignal(signal);
  if (error) throw error;
  const ids = audience === "staff"
    ? (data as StackSession[]).filter(s => s.play_date === date && !s.closed_at).map(s => s.id)
    : (data as OpenPlayAvailability[]).map(s => s.live_board_id);
  const rows: Attendance[] = [];
  await Promise.all(ids.filter(Boolean).map(async id => {
    const result = await db.rpc("get_paddle_stack", { p_session: id }).abortSignal(signal);
    if (result.error) throw result.error;
    const board = result.data as StackBoard | null;
    if (!board || board.status === "closed" || board.play_date !== date) return;
    const { play_date, start_hour, end_hour, checked_in, capacity } = board;
    rows.push({ play_date, start_hour, end_hour, checked_in, capacity });
  }));
  return rows;
}

export function useOpenPlayAttendance(enabled: boolean, audience: Audience) {
  const [rows, setRows] = useState<Attendance[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const db = createClient();
    const controller = new AbortController();
    const { signal } = controller;
    let reading = false;
    let legacy = false;
    async function refresh() {
      if (reading || document.hidden) return;
      reading = true;
      try {
        if (!legacy) {
          const { data, error } = await db.rpc("open_play_attendance").abortSignal(signal);
          if (signal.aborted) return;
          if (!error) {
            setRows(data ?? []);
            return;
          }
          if (error.code !== "PGRST202") throw error;
          legacy = true;
        }
        const counts = await readBoards(db, audience, localDate(), signal);
        if (!signal.aborted) setRows(counts);
      } catch {
        // Keep the separate reservation total visible when live attendance is unavailable.
        if (!signal.aborted) setRows([]);
      } finally {
        reading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, audience]);
  return enabled ? rows : [];
}

export function sessionCount(rows: Attendance[], date: string,
  { start, end, capacity }: { start: number; end: number; capacity: number | null }, reserved = 0) {
  const live = rows.find(row => row.play_date === date && row.start_hour === start && row.end_hour === end);
  const count = live ? live.checked_in : reserved;
  const limit = live ? live.capacity : capacity;
  const total = limit === null ? String(count) : `${count} / ${limit}`;
  return { total, limit, live: Boolean(live), label: `${total} ${live ? "checked in" : "reserved"}` };
}
