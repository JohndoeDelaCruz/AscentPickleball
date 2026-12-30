"use client";

import { halfHours } from "@/lib/booking-time";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarDays, Plus } from "lucide-react";
import { addDays, courtScheduleLabel, formatDate, formatHour, isPastSlot, localDate, money } from "@/lib/booking";
import { activeCourts, calendarCourts, defaultCourts } from "@/lib/courts";
import type { RegisterDay as RegisterData } from "@/lib/register";
import { resolveSchedule, scheduleHours, usesCourt, type ScheduleBlock } from "@/lib/schedule";
import { bookingStatusLabel, type CalendarBooking, type VenueSettings } from "@/lib/types";
import { reservationsForDateHref } from "@/lib/workspace";
import { CreateBookingModal } from "./create-booking-modal";
import { RegisterControl } from "./register-day";
import { StaffCancelBookingModal } from "./staff-cancel-booking-modal";
import { TablePagination, useTablePage } from "./table-pagination";
import { useAnimatedModal } from "./use-animated-modal";
import { sessionCount, useOpenPlayAttendance } from "./use-open-play-attendance";
import { WorkspacePageHeading } from "./workspace-page-heading";
import { useToast } from "./toast";
import styles from "./admin-calendar.module.css";

type CalendarRow = { hour: number; session?: ScheduleBlock };

export function AdminCalendar({ bookings, date, venue, manager, register, operator, openBooking = false }: {
  openBooking?: boolean;
  bookings: CalendarBooking[];
  date: string;
  venue: VenueSettings;
  manager: boolean;
  register: RegisterData | null;
  operator: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen, createClosing] = useAnimatedModal<true>(openBooking ? true : null);
  const [blockedBooking, setBlockedBooking, releaseClosing] = useAnimatedModal<CalendarBooking>();
  const showToast = useToast();
  const courts = calendarCourts(venue.courts ?? defaultCourts, bookings);
  const activeCourtCount = activeCourts(venue.courts).length;
  const activeBookings = bookings.filter(({ status }) => status !== "cancelled" && status !== "expired");
  const privateBookings = activeBookings.filter(({ booking_type }) => booking_type === "court");
  const schedule = resolveSchedule(venue, date);
  const sessions = schedule.blocks.filter(({ kind }) => kind === "open_play");
  const attendance = useOpenPlayAttendance(Boolean(createOpen) || (date === localDate() && sessions.length > 0), "staff");
  const hours = [...new Set([
    ...scheduleHours(schedule.blocks),
    ...activeBookings.flatMap(({ start_hour, duration }) =>
      halfHours(start_hour, start_hour + duration)),
  ])].sort((a, b) => a - b);
  const rows = hours.flatMap<CalendarRow>((hour) => {
    const session = sessions.find(({ start, end }) => start <= hour && hour < end);
    if (!session || session.court_ids) return [{ hour }];
    const entries: CalendarRow[] = hour === session.start ? [{ hour, session }] : [];
    // A court block can close an open-play session. Keep affected court slots visible.
    if (privateBookings.some((booking) => overlaps(booking, hour, hour + 0.5))) entries.push({ hour });
    return entries;
  });
  const pagination = useTablePage(rows.length, date);
  const pageRows = rows.slice(pagination.start, pagination.end);
  function openPlaySlot(session: ScheduleBlock) {
    const players = activeBookings
      .filter(b => b.booking_type === "open_play" && b.start_hour === session.start && b.start_hour + b.duration === session.end)
      .reduce((sum, b) => sum + b.participant_count, 0);
    const count = sessionCount(attendance, date, session, players);
    const conflict = privateBookings.some(b => b.court_id !== null && usesCourt(session, b.court_id)
      && overlaps(b, session.start, session.end));
    return (
      <div className={`${styles.slot} ${styles.openPlay}`}>
        <div>
          <strong>{!session.court_ids && activeCourtCount === 2 ? "Open play · both courts" : "Open play"}</strong>
          <small>{formatHour(session.start)}–{formatHour(session.end)} · {money(session.rate)} / person</small>
        </div>
        <div className={styles.capacity}>
          <strong>{count.label}</strong>
          {count.live && players > 0 && <small>{players} reserved</small>}
          {count.limit === null && <small>No player limit</small>}
          {conflict && <small>Court reserved or blocked</small>}
        </div>
      </div>
    );
  }

  return <div className={styles.calendar}>
    <WorkspacePageHeading title="Court calendar" actions={<>
      <label className="console-date">
        <CalendarDays size={16} aria-hidden="true" />
        <input type="date" aria-label="View date" value={date}
          min={addDays(localDate(), -365)} max={addDays(localDate(), 30)}
          onChange={(event) => event.target.value && router.push(`/admin?date=${event.target.value}`)} />
      </label>
      <button type="button" className="console-button primary" onClick={() => setCreateOpen(true)}>
        <Plus size={16} aria-hidden="true" /> {manager ? "Add booking or block" : "Add walk-in"}
      </button>
    </>} />
    <div className={styles.dayBar}>
      <div>
        <h2><time dateTime={date}>{formatDate(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</time></h2>
        <span>Philippine time</span>
      </div>
      {register && <RegisterControl compact data={register} shift={register.active?.own_shift ?? undefined} operator={operator} ready />}
    </div>
    {schedule.override && <p className={styles.override}>
      {schedule.override.name} · through {formatDate(schedule.override.end_date)}.
      {" "}Regular hours resume {formatDate(addDays(schedule.override.end_date, 1))}.
    </p>}
    {courts.length > 0 && rows.length > 0 ? <section className="console-panel">
      <div id="calendar-court-slots" tabIndex={-1} role="region" aria-label="Court calendar time slots" className={styles.schedule}>
        <table className={styles.table} style={courts.length > 2 ? { minWidth: 72 + courts.length * 136 } : undefined}>
          <colgroup><col className={styles.timeColumn} />{courts.map(({ id }) => <col key={id} />)}</colgroup>
          <thead><tr>
            <th scope="col">Time</th>
            {courts.map(({ id, name, active }) => <th scope="col" key={id}>{name}{!active && <small>Inactive</small>}</th>)}
          </tr></thead>
          <tbody>{pageRows.map(({ hour, session }, index) => {
            if (session) return <tr key={session.id}>
              <th scope="row">{formatHour(hour)}</th>
              <td colSpan={courts.length}>{openPlaySlot(session)}</td>
            </tr>;
            const current = sessions.find(s => s.start <= hour && hour < s.end);
            return <tr key={hour}>
              <th scope="row">{formatHour(hour)}</th>
              {courts.map(({ id, name, active }) => {
                // Merge only within the visible page. Keep blocks and release controls accessible.
                if (active && current?.court_ids && usesCourt(current, id)
                  && !privateBookings.some(b => b.court_id === id && overlaps(b, current.start, current.end))) {
                  if (index > 0 && hour > current.start) return null;
                  return <td key={id} className={styles.sessionCell} rowSpan={Math.min((current.end - hour) * 2, pageRows.length - index)}>
                    {openPlaySlot(current)}
                  </td>;
                }
                const available = schedule.blocks.some(block => block.kind === "court" && usesCourt(block, id)
                  && hour >= block.start && hour < block.end);
                const emptyLabel = current && usesCourt(current, id) ? "Unavailable" : available
                  ? isPastSlot(date, hour) ? "Past time" : "Available"
                  : courtScheduleLabel(venue, date, hour, 0.5, id) ?? "Closed";
                const booking = privateBookings.find((b) => b.court_id === id && overlaps(b, hour, hour + 0.5));
                // A reservation may continue across a page break or a full-width open-play row.
                const previous = pageRows[index - 1];
                if (booking && previous && !previous.session && previous.hour >= booking.start_hour) return null;
                let span = 1;
                if (booking) {
                  const end = booking.start_hour + booking.duration;
                  while (index + span < pageRows.length && !pageRows[index + span].session && pageRows[index + span].hour < end) span++;
                }
                return <td key={id} rowSpan={span}>
                  {booking ? <CalendarSlot booking={booking} date={date} manager={manager}
                    court={name} onRelease={() => setBlockedBooking(booking)} />
                    : <span className={styles.emptySlot}>{active ? emptyLabel : "Inactive"}</span>}
                </td>;
              })}
            </tr>;
          })}</tbody>
        </table>
      </div>
      <TablePagination {...pagination} label="Court calendar time slot pages" anchorId="calendar-court-slots" />
    </section> : <p className="notice">No scheduled court time on this date.</p>}
    <footer className={styles.footer}>
      <Link className="text-link" href={reservationsForDateHref(date)}>
        View reservations for this date <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </footer>
    {createOpen && <CreateBookingModal date={date} venue={venue} manager={manager} attendance={attendance}
      onClose={() => setCreateOpen(null)} closing={createClosing} />}
    {blockedBooking && <StaffCancelBookingModal booking={blockedBooking} releaseBlock closing={releaseClosing}
      onClose={() => setBlockedBooking(null)} onSaved={() => {
        showToast("Court block released.");
        setBlockedBooking(null);
      }} />}
  </div>;
}

function overlaps(booking: CalendarBooking, start: number, end: number) {
  return booking.start_hour < end && booking.start_hour + booking.duration > start;
}

function CalendarSlot({ booking, date, manager, court, onRelease }: {
  booking: CalendarBooking;
  date: string;
  manager: boolean;
  court: string;
  onRelease: () => void;
}) {
  const slot = <>
    <strong>{booking.customer_name}</strong>
    <small>{bookingStatusLabel(booking)} · {formatHour(booking.start_hour)}–{formatHour(booking.start_hour + booking.duration)}</small>
  </>;
  if (booking.status === "blocked") {
    return <div className={`${styles.slot} ${styles.blocked}`}>
      <div>{slot}</div>
      {manager && <button type="button" className={styles.release} onClick={onRelease}
        aria-label={`Release block on ${court} at ${formatHour(booking.start_hour)}`}>Release block</button>}
    </div>;
  }
  return <Link className={`${styles.slot} ${booking.status === "confirmed" ? styles.confirmed : styles.pending}`}
    href={reservationsForDateHref(date, booking.reference)}>{slot}</Link>;
}
