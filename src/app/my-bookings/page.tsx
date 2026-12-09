import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, CalendarDays, Clock3, History, Plus, ShoppingBag, Trophy, Users } from "lucide-react";
import { z } from "zod";
import { CurrentMatches } from "@/components/current-matches";
import { OffDutyCloseout } from "@/components/off-duty-closeout";
import app from "@/components/player-app.module.css";
import { PlayerIdentity } from "@/components/player-identity";
import { addDays, formatDate, formatHour, localDate, money, TIME_ZONE, upcomingBookingFilters } from "@/lib/booking";
import { pickupDeadline, pickupOrderPath, pickupOrderSchema } from "@/lib/counter-orders";
import { courtName } from "@/lib/courts";
import { getCurrentMembership, getSession, getVenue } from "@/lib/data";
import { membershipApplyPath, membershipStatus } from "@/lib/membership-applications";
import { playerFinalResultsPath } from "@/lib/paddle-stack";
import { bookingPayments } from "@/lib/payment";
import { playerBookingsPath, playerLeaderboardPath, playerOpenPlayBookingPath, playerOpenPlayPath } from "@/lib/player";
import { getPlayerProfile, getPlayerRecognition } from "@/lib/player-data";
import type { Shift } from "@/lib/pos";
import { createClient } from "@/lib/supabase/server";
import { bookingStatusLabel, type Booking } from "@/lib/types";
import styles from "./my-bookings.module.css";

export const metadata: Metadata = { title: "Player Home", robots: { index: false, follow: false } };

const bookingColumns = "id,court_id,booking_type,participant_count,booking_date,start_hour,duration,total_amount,payment_option,initial_payment_amount,paid_amount,status,hold_expires_at";
const matchRecordSchema = z.object({
  played: z.int().nonnegative(),
  wins: z.int().nonnegative(),
  losses: z.int().nonnegative(),
});
type BookingSummary = Pick<Booking,
  "id" | "court_id" | "booking_type" | "participant_count" | "booking_date" | "start_hour" | "duration" |
  "total_amount" | "payment_option" | "initial_payment_amount" | "paid_amount" | "status" | "hold_expires_at"
>;

const deadlineClock = new Intl.DateTimeFormat("en-PH", {
  timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit",
});

export default async function MyBookings() {
  const { user, staff, offDuty } = await getSession();
  if (!user) redirect("/login?next=/my-bookings");

  const db = await createClient();
  const now = new Date();
  const { today, hour, dateFilter, statusFilter } = upcomingBookingFilters(now);
  const nowIso = now.toISOString();
  const upcoming = () => db.from("bookings").select(bookingColumns).eq("user_id", user.id)
    .or(dateFilter);

  const [
    { venue },
    { data: upcomingRows, error: bookingsError },
    { data: hold },
    membership,
    { data: pickupRows },
    openShiftResult,
    player,
    matchRecordResult,
    recognition,
  ] = await Promise.all([
    getVenue(),
    upcoming()
      .or(statusFilter)
      .order("booking_date").order("start_hour").order("id").limit(3),
    upcoming()
      .eq("status", "awaiting_payment").gt("hold_expires_at", nowIso)
      .order("hold_expires_at").order("id").limit(1).maybeSingle(),
    getCurrentMembership(user.id),
    db.rpc("list_my_counter_orders"),
    offDuty ? db.rpc("pos_own_open_shift").maybeSingle() : null,
    staff ? null : getPlayerProfile(user.id),
    staff ? null : db.rpc("paddle_stack_my_match_record"),
    staff ? null : getPlayerRecognition(false),
  ]);

  const matchRecord = matchRecordSchema.safeParse(matchRecordResult?.data).data;
  const winRate = matchRecord?.played ? Math.round(matchRecord.wins * 100 / matchRecord.played) : 0;
  const bookings: BookingSummary[] = upcomingRows ?? [];
  const hasToday = bookings.some((booking) => booking.booking_date === today);
  const openShift = openShiftResult?.data as Shift | null | undefined;
  const paymentExpiry = hold?.hold_expires_at ? new Date(hold.hold_expires_at) : null;
  const paymentDay = paymentExpiry && localDate(paymentExpiry);
  const paymentDue = paymentDay === today ? "today"
    : paymentDay === addDays(today, 1) ? "tomorrow"
      : paymentDay ? formatDate(paymentDay, { month: "short", day: "numeric" }) : "";
  const currentMembershipStatus = membership && membershipStatus(membership, today);
  const pickup = z.array(pickupOrderSchema).safeParse(pickupRows).data
    ?.filter((order) => order.status === "pending" && Date.parse(order.expires_at) > now.getTime())
    .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at))[0];
  const showOpenPlay = venue.schedule_config
    ? venue.schedule_config.weekly.some((block) => block.kind === "open_play") ||
      venue.schedule_config.overrides.some((period) =>
        period.end_date >= today && period.blocks.some((block) => block.kind === "open_play"))
    : venue.open_play_enabled;
  const titleForBooking = (booking: Pick<Booking, "booking_type" | "court_id">) =>
    booking.booking_type === "open_play" ? "Open play"
      : booking.court_id === null ? "Private court" : courtName(venue.courts, booking.court_id);

  return (
    <main id="main" className={player ? `${app.page} ${styles.playerHome}` : `container content-page ${styles.page}`}>
      {player ? (
        <>
          <header className={app.header}>
            <h1>Home</h1>
            <Link href="/book" className={app.action}><Plus size={18} aria-hidden="true" /> Book a court</Link>
          </header>
          <PlayerIdentity name={user.user_metadata?.full_name} email={user.email} joined={user.created_at} profile={player.profile}
            membership={currentMembershipStatus} compact heading="h2"
            coverAction={
              <Link href="/order" prefetch={false} className={styles.pickupShortcut} aria-label="My pickup orders">
                <span className={styles.pickupShortcutLabel} aria-hidden="true">My pickup orders</span>
                <span className={styles.pickupShortcutIcon} aria-hidden="true"><ShoppingBag size={19} /></span>
              </Link>
            } />
        </>
      ) : (
        <header className={styles.heading}>
          <h1>My bookings</h1>
          {(bookings.length > 0 || bookingsError) && (
            <Link href="/book" className="button button-dark button-small">
              Book a court
            </Link>
          )}
        </header>
      )}
      {offDuty && (
        <div className="notice" role="status">
          <span>Another front desk staff member is on duty today. If you’re covering the shift, ask a manager to update today’s assignment.</span>
        </div>
      )}
      {openShift && <OffDutyCloseout shift={openShift} operator={user.email ?? "Signed-in staff"} />}
      {hold && paymentExpiry && (
        <section className={styles.paymentNotice} aria-labelledby="customer-payment-due">
          <span className={styles.iconTile}><Clock3 size={19} aria-hidden="true" /></span>
          <div>
            <h2 id="customer-payment-due">
              <time dateTime={paymentExpiry.toISOString()}>
                {money(bookingPayments(hold).initial)} due {paymentDue} at{" "}
                <span className={styles.deadlineClock}>{deadlineClock.format(paymentExpiry)}</span>
              </time>
            </h2>
            <p>{titleForBooking(hold)} · GCash payment</p>
          </div>
          <Link href={`/booking/${hold.id}#gcash-payment`} className="button button-dark button-small">
            Continue payment
          </Link>
        </section>
      )}

      {player && <CurrentMatches playerHome />}
      {player && (
        <section className={styles.matchRecord} aria-labelledby="customer-match-record">
          <div className={styles.recordHeading}>
            <h2 id="customer-match-record">Match record</h2>
            <span>All time</span>
          </div>
          {matchRecord ? (
            <>
              <dl className={styles.matchStats}>
                <div><dt>Played</dt><dd>{matchRecord.played}</dd></div>
                <div><dt>Wins</dt><dd>{matchRecord.wins}</dd></div>
                <div><dt>Losses</dt><dd>{matchRecord.losses}</dd></div>
                <div><dt>Win rate</dt><dd>{winRate}%</dd></div>
              </dl>
              {!matchRecord.played && <p>No matches linked to your account yet.</p>}
            </>
          ) : <p>Match record couldn’t be loaded. Refresh to try again.</p>}
          {recognition?.latest_session && (
            <Link href={playerFinalResultsPath(recognition.latest_session.session_id)}
              className={styles.latestResults} prefetch={false}>
              <CalendarDays size={17} aria-hidden="true" /> Your last session
            </Link>
          )}
        </section>
      )}
      {player && (
        <div className={styles.openPlayLinks}>
          <Link href={playerOpenPlayPath} className={app.card} prefetch={false}>
            <span className={app.iconTile}><History size={19} aria-hidden="true" /></span> Session history
          </Link>
          <Link href={playerLeaderboardPath} className={app.card} prefetch={false}>
            <span className={app.iconTile}><Trophy size={19} aria-hidden="true" /></span> Monthly leaderboard
          </Link>
        </div>
      )}

      <div className={styles.columns}>
        <section aria-labelledby="customer-upcoming">
          <header className={styles.sectionHeader}>
            <h2 id="customer-upcoming">{hasToday ? "Today and upcoming" : "Upcoming bookings"}</h2>
            <Link href={playerBookingsPath} prefetch={false} className={player ? app.quietAction : styles.textLink}>View bookings</Link>
          </header>
          {bookingsError ? (
            <div className="error-message" role="alert">Upcoming bookings couldn’t be loaded. Please refresh and try again.</div>
          ) : bookings.length ? (
            <ul className={`panel ${styles.bookings}`} role="list">
              {bookings.map((booking) => {
                const title = titleForBooking(booking);
                const bookingTime = `${formatHour(booking.start_hour)}–${formatHour(booking.start_hour + booking.duration)}`;
                const date = formatDate(booking.booking_date, { weekday: "short", month: "short", day: "numeric" });
                const { balance } = bookingPayments(booking);
                const inProgress = booking.booking_date === today && booking.start_hour <= hour && booking.status === "confirmed";
                const statusId = `booking-status-${booking.id}`;
                return (
                  <li key={booking.id}>
                    <Link href={`/booking/${booking.id}`} prefetch={false} className={styles.booking}
                      aria-label={`View booking for ${title}, ${date}, ${bookingTime}`} aria-describedby={statusId}>
                      <div className={styles.dateTile} aria-hidden="true">
                        <span>{formatDate(booking.booking_date, { month: "short" })}</span>
                        <strong>{formatDate(booking.booking_date, { day: "numeric" })}</strong>
                      </div>
                      <div className={styles.bookingInfo}>
                        <h3>
                          {title}
                          {booking.booking_type === "open_play" && (
                            <span> · {booking.participant_count} {booking.participant_count === 1 ? "pass" : "passes"}</span>
                          )}
                        </h3>
                        <p>{date} · {bookingTime}</p>
                        <div id={statusId}>
                          <div className={styles.bookingStatuses}>
                            <span className={styles.status} data-tone={booking.status === "confirmed" ? "green" : "amber"}>
                              {bookingStatusLabel(booking)}
                            </span>
                            {inProgress && <span className={styles.status}>In progress</span>}
                          </div>
                          {booking.status === "confirmed" && (
                            <p>{balance > 0 ? `${money(balance)} balance at the venue` : "Fully paid"}</p>
                          )}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={`panel ${styles.empty}`}>
              <span className={app.iconTile}><CalendarDays size={20} aria-hidden="true" /></span>
              <h3>No upcoming bookings</h3>
              <p>Find a court time{showOpenPlay && " or join a shared open-play session"}.</p>
              {(!player || showOpenPlay) && <div className={styles.emptyActions}>
                {!player && (
                <Link href="/book" className="button button-dark button-small">
                  Book a court
                </Link>
                )}
                {showOpenPlay && <Link href={playerOpenPlayBookingPath} className={player ? app.action : "button button-outline button-small"}>
                  <Users size={17} aria-hidden="true" /> Join Open Play
                </Link>}
              </div>}
            </div>
          )}
        </section>

        {(!player || pickup) && (
          <aside className={styles.sidebar} aria-label={player ? "Pickup orders" : "Membership and pickup orders"}>
            {!player && (
              <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-membership">
                <h2 id="customer-membership"><BadgeCheck size={18} aria-hidden="true" /> Membership</h2>
                {membership && currentMembershipStatus && (
                  <>
                    <span className={styles.status}
                      data-tone={currentMembershipStatus === "Active" ? "green" : membership.status === "approved" ? undefined : "amber"}>
                      {currentMembershipStatus}
                    </span>
                    <p className={styles.itemName}>{membership.plan_name}</p>
                    {membership.status === "approved" && membership.expires_on && (
                      <p>{currentMembershipStatus === "Expired" ? "Expired on" : "Expires on"} {formatDate(membership.expires_on)}</p>
                    )}
                  </>
                )}
                {membership === undefined && <p>Membership status couldn’t be loaded.</p>}
                {membership === null && <p>Explore member rates and benefits.</p>}
                {currentMembershipStatus === "Awaiting payment" ? (
                  <Link href={membershipApplyPath} className={styles.textLink}>
                    Continue membership payment
                  </Link>
                ) : (
                  <Link href={membership === null ? "/membership" : "/account#account-membership-heading"} className={styles.textLink}>
                    {membership === null ? "View membership plans" : "View membership"}
                  </Link>
                )}
              </section>
            )}
            {pickup && (
              <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-pickup">
                <h2 id="customer-pickup"><ShoppingBag size={18} aria-hidden="true" /> Pickup order</h2>
                <p className={styles.itemName}>{pickup.quantity} × {pickup.product_name}</p>
                <p>Pick up by {pickupDeadline(pickup.expires_at)}</p>
                <Link href={pickupOrderPath(pickup.product_id, pickup.id)} prefetch={false} className={styles.textLink}>
                  View pickup order
                </Link>
              </section>
            )}
            {!player && (
              <Link href="/order" prefetch={false} className={`${styles.textLink} ${styles.ordersLink}`}>
                My pickup orders
              </Link>
            )}
          </aside>
        )}
      </div>
      {!player && <CurrentMatches />}
    </main>
  );
}
