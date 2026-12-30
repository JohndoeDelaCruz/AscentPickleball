import { addDays, calculateCourtTotal, isPastSlot, isSlotAvailable } from "./booking";
import { resolveSchedule } from "./schedule";
import { activeCourts } from "./courts";
import type { Availability, VenueSettings } from "./types";

export type BusyWindow = { today: string; days: Record<string, Availability[]> };
export type CourtOption = { court: number; name: string; hour: number; duration: number; total: number };

// Scan each court separately so a gap or switch to open play always breaks a run.
export function courtOptions(venue: VenueSettings, date: string, slots: Availability[], duration: number, now: Date) {
  const choices: CourtOption[] = [];
  for (const {id, name} of activeCourts(venue.courts)) {
    const hours = Array<boolean>(24).fill(false);
    for (const block of resolveSchedule(venue, date, id).blocks) {
      if (block.kind === "court") hours.fill(true, block.start, block.end);
    }
    let run = 0;
    for (let hour = 23; hour >= 0; hour--) {
      run = hours[hour] && isSlotAvailable(slots, id, hour, 1) && !isPastSlot(date, hour, now) ? run + 1 : 0;
      if (!run) continue;
      const length = Math.min(run, duration);
      const total = calculateCourtTotal(venue, hour, length, date, id);
      if (total !== null) choices.push({ court:id, name, hour, duration:length, total });
    }
  }
  return choices.sort((a,b) => b.duration-a.duration || a.hour-b.hour || a.court-b.court);
}

export function availabilityStrip(venue: VenueSettings, busy: BusyWindow, duration: number, now: Date) {
  const counts: Record<string, number> = {};
  for (let i=0; i<=30; i++) {
    const date = addDays(busy.today, i);
    counts[date] = courtOptions(venue, date, busy.days[date] ?? [], duration, now)
      .filter(option => option.duration === duration).length;
  }
  return counts;
}
