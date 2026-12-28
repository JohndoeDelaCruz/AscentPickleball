import { Ace } from "@/components/ace";
import { CalendarDays, History, Plus } from "lucide-react";
import { DashboardLink } from "@/components/dashboard-link";
import { formatDate } from "@/lib/booking";
import { playerBookingsPath } from "@/lib/player";
import styles from "./booking-layout.module.css";

export function BookingBanner() {
  return (
    <header className={styles.banner}>
      <h1>Court <em>bookings</em></h1>
      <div className={styles.actions}>
        <DashboardLink href="/book" prefetchOnIntent={false}>
          <Plus size={18} aria-hidden="true" /> Book a court
        </DashboardLink>
      </div>
    </header>
  );
}

export function BookingViews({ all }: { all: boolean }) {
  const path = playerBookingsPath;
  return (
    <nav className={styles.views} aria-label="Booking views">
      <DashboardLink href={path} aria-current={!all ? "page" : undefined} scroll={false} prefetchOnIntent={false}>
        <CalendarDays size={17} aria-hidden="true" /> Upcoming
      </DashboardLink>
      <DashboardLink href={`${path}?view=all`} aria-current={all ? "page" : undefined} scroll={false} prefetchOnIntent={false}>
        <History size={17} aria-hidden="true" /> All bookings
      </DashboardLink>
    </nav>
  );
}

export function BookingDate({ date }: { date: string }) {
  return (
    <time className={styles.stub} dateTime={date}>
      <span aria-hidden="true">{formatDate(date, { month: "short" })}</span>
      <strong aria-hidden="true">{formatDate(date, { day: "numeric" })}</strong>
      <span aria-hidden="true">{formatDate(date, { weekday: "short" })}</span>
      <span className="sr-only">{formatDate(date)}</span>
    </time>
  );
}

export function BookingPlaceholders() {
  return (
    <div className={styles.placeholders} role="status">
      <span className="sr-only">Loading bookings…</span>
      {Array.from({ length: 3 }, (_, index) => <span key={index} aria-hidden="true">{index === 0 && <Ace scene="practice" />}</span>)}
    </div>
  );
}
