import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, BadgeCheck, CalendarDays, ChevronRight, History, Settings, ShoppingBag, Trophy, UsersRound } from "lucide-react";
import { z } from "zod";
import { CurrentMatches } from "@/components/current-matches";
import { DashboardRetry } from "@/components/dashboard-retry";
import { OffDutyCloseout } from "@/components/off-duty-closeout";
import { PlayerIdentity } from "@/components/player-identity";
import { PlayerMatchRecord } from "@/components/player-match-record";
import { formatDate, upcomingBookingFilters } from "@/lib/booking";
import { pickupDeadline, pickupOrderPath, pickupOrderSchema } from "@/lib/counter-orders";
import { getCurrentMembership, getSession, getVenue } from "@/lib/data";
import { membershipApplyPath, membershipStatus } from "@/lib/membership-applications";
import { bookingSummaryColumns } from "@/lib/player-bookings";
import { playerFinalResultsPath, type PlayerOpenPlay } from "@/lib/paddle-stack";
import { playerLeaderboardPath, playerMatchRecordSchema, playerOpenPlayPath } from "@/lib/player";
import { getPlayerProfile, getPlayerRecognition } from "@/lib/player-data";
import type { Shift } from "@/lib/pos";
import { createClient } from "@/lib/supabase/server";
import { BookingOverview } from "./booking-overview";
import styles from "./my-bookings.module.css";
import layout from "@/components/player-page.module.css";

export const metadata: Metadata = { title: "Player home", robots: { index: false, follow: false } };

export default async function MyBookings() {
  const { user, staff, offDuty } = await getSession();
  if (!user) redirect("/login?next=/my-bookings");

  const db = await createClient();
  const now = new Date();
  const { today, hour, dateFilter, statusFilter } = upcomingBookingFilters(now);
  const nowIso = now.toISOString();
  const upcoming = () => db.from("bookings").select(bookingSummaryColumns).eq("user_id", user.id)
    .or(dateFilter);

  const [
    { venue },
    { data: upcomingRows, error: bookingsError },
    { data: hold, error: paymentError },
    membership,
    { data: pickupRows, error: pickupError },
    openShiftResult,
    player,
    openPlay,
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
    // Include the queue on first paint so the card never pushes the match record down on hydration.
    staff ? null : db.rpc("paddle_stack_player_home"),
  ]);

  const openShift = openShiftResult?.data as Shift | null | undefined;
  const currentMembershipStatus = membership ? membershipStatus(membership, today) : membership;
  const pickupResult = z.array(pickupOrderSchema).safeParse(pickupRows);
  const pickup = pickupResult.data
    ?.filter((order) => order.status === "pending" && Date.parse(order.expires_at) > now.getTime())
    .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at))[0];
  const showOpenPlay = venue.schedule_config
    ? venue.schedule_config.weekly.some((block) => block.kind === "open_play") ||
      venue.schedule_config.overrides.some((period) =>
        period.end_date >= today && period.blocks.some((block) => block.kind === "open_play"))
    : venue.open_play_enabled;

  const bookings = (
    <>
      <BookingOverview
        playerHome={Boolean(player)}
        bookings={upcomingRows ?? []}
        hold={hold ?? null}
        now={now.getTime()}
        courts={venue.courts}
        bookingsUnavailable={Boolean(bookingsError)}
        paymentUnavailable={Boolean(paymentError)}
        showOpenPlay={showOpenPlay}
      >
        <aside className={styles.sidebar} aria-label="Membership and pickup orders">
          {(!player || membership === undefined) && <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-membership">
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
            {membership === undefined && <div className="dashboard-feedback" role="status">
              <p>Membership status couldn’t load.</p>
              <DashboardRetry label="Retry membership" />
            </div>}
            {membership === null && <p>Explore member rates and benefits.</p>}
            {currentMembershipStatus === "Awaiting payment" ? (
              <Link href={membershipApplyPath} className={styles.textLink}>
                Continue membership payment <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : membership !== undefined && (
              <Link href={membership === null ? "/membership" : "/account#account-membership-heading"} className={styles.textLink}>
                {membership === null ? "View membership plans" : "View membership"} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </section>}
          {pickup && (
            <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-pickup">
              <h2 id="customer-pickup"><ShoppingBag size={18} aria-hidden="true" /> Pickup order</h2>
              <p className={styles.itemName}>{pickup.quantity} × {pickup.product_name}</p>
              <p>Pick up by {pickupDeadline(pickup.expires_at)}</p>
              <Link href={pickupOrderPath(pickup.product_id, pickup.id)} prefetch={false} className={styles.textLink}>
                View pickup order <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </section>
          )}
          {(pickupError || !pickupResult.success) && (
            <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-pickup-error">
              <h2 id="customer-pickup-error"><ShoppingBag size={18} aria-hidden="true" /> Pickup orders</h2>
              <div className="dashboard-feedback" role="status">
                <p>Pickup orders couldn’t load.</p>
                <DashboardRetry label="Retry pickup orders" />
              </div>
            </section>
          )}
          {!player && <Link href="/order" prefetch={false} className={`${styles.textLink} ${styles.ordersLink}`}>
            My pickup orders <ArrowUpRight size={15} aria-hidden="true" />
          </Link>}
        </aside>
      </BookingOverview>
      <CurrentMatches playerHome={Boolean(player)} initial={openPlay?.data as PlayerOpenPlay | null} />
    </>
  );

  if (!player) return (
    <main id="main" className={`container content-page player-dashboard ${styles.page}`}>
      <header className={styles.heading}>
        <h1>My bookings</h1>
        <Link href="/account" className={styles.textLink}>
          <Settings size={16} aria-hidden="true" /> Account settings
        </Link>
      </header>
      {offDuty && (
        <div className="notice" role="status">
          <span>Another front desk staff member is on duty today. If you’re covering the shift, ask a manager to update today’s assignment.</span>
        </div>
      )}
      {openShift && <OffDutyCloseout shift={openShift} operator={user.email ?? "Signed-in staff"} />}
      {bookings}
    </main>
  );

  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const shortcuts = [
    { label: "Book a court", href: "/book", icon: CalendarDays },
    { label: showOpenPlay ? "Join open play" : "Open play", href: showOpenPlay ? "/book?play=open" : playerOpenPlayPath, icon: UsersRound },
    { label: "Membership", href: "/membership", icon: BadgeCheck },
    { label: "Pickup orders", href: "/order", icon: ShoppingBag },
  ];

  return (
    <main id="main" className={`player-dashboard ${layout.page} ${styles.playerHome}`}>
      <PlayerIdentity name={user.user_metadata?.full_name} joined={user.created_at}
        profile={player.profile} email={user.email} membership={currentMembershipStatus} greeting={greeting} />
      <nav className={styles.shortcuts} aria-label="Quick actions">
        {shortcuts.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} prefetch={false}>
            <span><Icon size={23} aria-hidden="true" /></span>
            {label}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <div className={styles.homeGrid}>
        <div className={styles.schedule}>
          {bookings}
        </div>
        <aside className={styles.activity} aria-label="Player activity">
          <Suspense fallback={<section className={`panel ${styles.recordLoading}`} aria-busy="true">
            <span className="sr-only" role="status">Loading match record…</span>
            <span aria-hidden="true" /><span aria-hidden="true" />
          </section>}>
            <MatchRecord />
          </Suspense>
          <div className={styles.openPlayLinks}>
            <Link href={playerOpenPlayPath} prefetch={false}>
              <History size={20} aria-hidden="true" /> Session history <ChevronRight size={18} aria-hidden="true" />
            </Link>
            <Link href={playerLeaderboardPath} prefetch={false}>
              <Trophy size={20} aria-hidden="true" /> Monthly leaderboard <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}

async function MatchRecord() {
  const db = await createClient();
  const [result, recognition] = await Promise.all([db.rpc("paddle_stack_my_match_record"), getPlayerRecognition(false)]);
  const record = playerMatchRecordSchema.safeParse(result.data).data;
  return <PlayerMatchRecord home id="customer-match-record" period="All time" record={record} emptyMessage="Play a scored match to start your record.">
    {recognition?.latest_session && <Link href={playerFinalResultsPath(recognition.latest_session.session_id)} className={styles.textLink} prefetch={false}>
      <CalendarDays size={17} aria-hidden="true" /> Your last session
    </Link>}
  </PlayerMatchRecord>;
}
