import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, BadgeCheck, CalendarDays, ChevronRight, History, Settings, ShoppingBag, Trophy, UsersRound } from "lucide-react";
import { z } from "zod";
import { ClubLink } from "@/components/club/club-link";
import { MemberPass } from "@/components/player-pass";
import { PlayerProgress, Recap } from "@/components/player-progress";
import progress from "@/components/player-progress.module.css";
import type { RecordStats } from "@/lib/ascent-club";
import type { Insights } from "@/lib/play-insights";
import { CurrentMatches, PlayerHomeSchedule } from "@/components/current-matches";
import { DashboardRetry } from "@/components/dashboard-retry";
import { OffDutyCloseout } from "@/components/off-duty-closeout";
import { playerIdentity } from "@/components/player-identity";
import { PlayerMatchRecord } from "@/components/player-match-record";
import { addDays, formatDate, formatHour, localDate, upcomingBookingFilters } from "@/lib/booking";
import { pickupDeadline, pickupOrderPath, pickupOrderSchema } from "@/lib/counter-orders";
import { getCurrentMembership, getSession, getVenue } from "@/lib/data";
import { membershipApplyPath, membershipStatus } from "@/lib/membership-applications";
import { bookingSummaryColumns } from "@/lib/player-bookings";
import { playerFinalResultsPath, type PlayerOpenPlay } from "@/lib/paddle-stack";
import { playerLeaderboardPath, playerMatchRecordSchema, playerOpenPlayPath, playerProfilePath } from "@/lib/player";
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
  const { today, dateFilter, statusFilter } = upcomingBookingFilters(now);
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
    lastBooking,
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
    // Show the live queue in the greeting on first paint.
    staff ? null : db.rpc("paddle_stack_player_home"),
    staff ? null : db.from("bookings").select(bookingSummaryColumns).eq("user_id",user.id)
      .eq("status","confirmed").lt("booking_date",today).order("booking_date",{ascending:false})
      .order("start_hour",{ascending:false}).limit(1).maybeSingle(),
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
      {!player && <CurrentMatches />}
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

  const { profile } = player;
  const { displayName, initials, isMember, canJoin, membershipHref, membershipLabel } =
    playerIdentity(user.user_metadata?.full_name, profile, currentMembershipStatus);
  const next = upcomingRows?.find(row=>row.status==="confirmed");
  const last = lastBooking?.data;
  const repeat = last && addDays(today, ((new Date(last.booking_date).getUTCDay()-new Date(today).getUTCDay()+7)%7)||7);
  const again = last && (last.booking_type==="court"
    ? `/book?court=${last.court_id}&date=${repeat}&start=${last.start_hour}&duration=${last.duration}`
    : `/book?play=open&date=${repeat}&session=${last.start_hour}&players=${last.participant_count}`);
  const welcomeMessage = next?.status === "confirmed"
    ? `${next.booking_type==="open_play" ? "Open play" : "Court time"} · ${formatDate(next.booking_date, { month: "short", day: "numeric" })} at ${formatHour(next.start_hour).replace(" ", "\u00a0")}`
    : showOpenPlay ? "Ready to play? Book a court or join open play." : "Ready to play? Pick a time for your next game.";
  const shortcuts = [
    { label: "Book a court", href: "/book", icon: CalendarDays },
    { label: showOpenPlay ? "Join open play" : "Open play", href: showOpenPlay ? "/book?play=open" : playerOpenPlayPath, icon: UsersRound },
    { label: "Membership", href: "/membership", icon: BadgeCheck },
    { label: "Pickup orders", href: "/order", icon: ShoppingBag },
  ];

  return (
    <main id="main" className={`player-dashboard ${layout.page} ${styles.playerHome}`}>
      <div className={styles.homeGrid}>
        <div className={styles.schedule}>
          <PlayerHomeSchedule initialTime={now.getTime()} initial={openPlay?.data as PlayerOpenPlay | null}
            firstName={profile.nickname.trim() || displayName.split(/\s+/)[0]} welcomeMessage={welcomeMessage}
            appointment={next && {date:next.booking_date,hour:next.start_hour}}
            avatar={<Link href={playerProfilePath} className={styles.profileLink} aria-label={`View profile for ${displayName}`}>
              {profile.avatar_data ? <img src={profile.avatar_data} alt="" width={44} height={44} /> : initials}
            </Link>}
            membership={canJoin && user.created_at ? <time className={styles.joined} dateTime={user.created_at}>
              Joined {formatDate(localDate(new Date(user.created_at)), { month: "short", year: "numeric" })}
            </time> : <Link href={membershipHref}>
              <BadgeCheck size={16} aria-hidden="true" /> {isMember ? "Active member" : membershipLabel}
            </Link>}
            shortcuts={shortcuts.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href} prefetch={false}>
                <span><Icon aria-hidden="true" /></span>{label}
              </Link>
            ))}>
            {(again || isMember) && <div className={progress.tools}>
              {again && <Link href={again} prefetch={false}><History size={17}/> Book again</Link>}
              {isMember && membership?.expires_on && <MemberPass pass={{id:membership.id, plan:membership.plan_name,
                name:displayName, expires:membership.expires_on}}/>}
            </div>}
            <ClubLink/>
            {bookings}
          </PlayerHomeSchedule>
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
  const [result, recognition, personal] = await Promise.all([
    db.rpc("club_screen", { p_view: "player", p_period: null }), getPlayerRecognition(true), db.rpc("my_play_insights")
  ]);
  const insights=personal.data as Insights|null;
  const source = result.error ? await db.rpc("paddle_stack_my_match_record") : result;
  const record = playerMatchRecordSchema.safeParse(source.data).data;
  const stats: RecordStats | undefined = result.data ? {
    ...result.data, sessionTitles: recognition?.titles.length, kudos: recognition?.total_kudos,
  } : undefined;
  return <><PlayerMatchRecord home id="customer-match-record" period="All time" record={record} emptyMessage="Play a scored match to start your record.">
    {recognition?.latest_session && <Link href={playerFinalResultsPath(recognition.latest_session.session_id)} className={styles.textLink} prefetch={false}>
      <CalendarDays size={17} aria-hidden="true" /> Your last session
    </Link>}
  </PlayerMatchRecord>
    {record && <PlayerProgress insights={insights} today={localDate()} stats={stats}/>}
    {insights && <Recap data={insights}/>}
  </>;
}
