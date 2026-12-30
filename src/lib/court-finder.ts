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
    const hours = Array<boolean>(48).fill(false);
    for (const block of resolveSchedule(venue, date, id).blocks) {
      if (block.kind === "court") hours.fill(true, block.start * 2, block.end * 2);
    }
    let run = 0;
    for (let tick = 47; tick >= 0; tick--) {
      const hour = tick / 2;
      run = hours[tick] && isSlotAvailable(slots, id, hour, 0.5) && !isPastSlot(date, hour, now) ? run + 0.5 : 0;
      if (run < 1) continue;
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
