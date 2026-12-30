import { bookingTime } from "@/lib/booking-time";
import { CardParticles } from "../card-particles";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Gift, LockKeyhole, Plus, UsersRound, Volleyball } from "lucide-react";
import { addDays, formatDate, formatHour, money } from "@/lib/booking";
import type { Actions, Lessons, Responses, Rewards } from "@/lib/ascent-club";
import { skillLevels } from "@/lib/skill-level";
import s from "./club.module.css";

const short = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

export function Partners({ data, act, today, busy, level, name }: Actions & { data: Responses["partners"] }) {
  const [filter, choose] = useState("");
  const [day, setDay] = useState(today);
  const people = data.people.filter((p) => p.invite || !filter || p.level === filter);
  return (
    <div className={s.cols}>
      <div className={s.stack}>
        <section className={s.banner}>
          <CardParticles />
          <UsersRound size={32} />
          <h2>Find a partner</h2>
          <p>Invite another player to open play at Ascent. You’ll each need a separate booking.</p>
          {data.visible && (
            <strong>
              {name} · {level}
            </strong>
          )}
        </section>
        <section className={s.box}>
          <h2>
            <LockKeyhole size={18} /> Discovery is {data.visible ? "on" : "off"}
          </h2>
          <p>
            {data.visible
              ? "Other members in discovery can see your nickname and skill level."
              : "Opt in to share your nickname and skill level with other participating members."}{" "}
            Your phone number and email stay private.
          </p>
          {data.visible ? (
            <button
              disabled={busy}
              className={s.secondary}
              onClick={() =>
                act(
                  "hide",
                  {},
                  "Your profile is hidden.",
                  "Hide your listing and withdraw existing invitations?",
                )
              }
            >
              Turn off discovery
            </button>
          ) : (
            <button
              disabled={busy}
              className={s.primary}
              onClick={() => act("show", {}, "You’re listed in partner discovery.")}
            >
              Join partner discovery
            </button>
          )}
          <Link className={s.refresh} href="/profile">
            Edit nickname and skill level ↗
          </Link>
        </section>
      </div>
      <section className={s.box}>
        <h2>Players at Ascent</h2>
        {!data.visible ? (
          <p>Join to browse players and exchange invitations.</p>
        ) : (
          <>
            <div className={s.form}>
              <label>
                Invite for
                <input
                  type="date"
                  min={today}
                  max={addDays(today, 30)}
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </label>
              <label>
                Skill level
                <select value={filter} onChange={(e) => choose(e.target.value)}>
                  <option value="">All levels</option>
                  {Object.entries(skillLevels).map(([id, v]) => (
                    <option value={id} key={id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!people.length && <p>No players available at this level yet.</p>}
            {people.map((p) => {
              const invite = p.invite;
              return (
                <article className={s.line} key={p.id}>
                  <div className={s.row}>
                    <div>
                      <strong>{p.name}</strong>
                      <small>
                        {skillLevels[p.level as keyof typeof skillLevels]?.label ?? "Intermediate"}
                      </small>
                    </div>
                    <button
                      disabled={busy}
                      className={s.danger}
                      onClick={() =>
                        act(
                          "block",
                          { id: p.id },
                          "Player blocked.",
                          "Block " +
                            p.name +
                            " and end all invites? This hides both profiles from one another.",
                        )
                      }
                    >
                      Block
                    </button>
                  </div>
                  {invite && (
                    <p>
                      {invite.state === "accepted"
                        ? "Playing together"
                        : invite.outgoing
                          ? "Invite sent"
                          : "Invited you"}{" "}
                      · {short(invite.day)}
                    </p>
                  )}
                  <div className={s.buttons}>
                    {!invite ? (
                      <button
                        className={s.primary}
                        disabled={busy || !day}
                        onClick={() => act("invite", { id: p.id, day }, "Invitation sent.")}
                      >
                        Invite for {day && short(day)}
                      </button>
                    ) : invite.state === "pending" && !invite.outgoing ? (
                      <>
                        <button
                          className={s.primary}
                          disabled={busy}
                          onClick={() => act("accept", { id: invite.id }, "Invitation accepted.")}
                        >
                          Accept
                        </button>
                        <button
                          className={s.secondary}
                          disabled={busy}
                          onClick={() => act("decline", { id: invite.id }, "Invitation declined.")}
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <>
                        {invite.state === "accepted" && (
                          <Link className={s.primary} href={"/book?play=open&date=" + invite.day}>
                            Book open play
                          </Link>
                        )}
                        <button
                          className={s.secondary}
                          disabled={busy}
                          onClick={() => act("withdraw", { id: invite.id }, "Invitation withdrawn.")}
                        >
                          Withdraw
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </>
        )}
      </section>
    </div>
  );
}

export function Coaching({
  data,
  booking,
  manager,
  staff,
  busy,
  today,
  act,
}: Actions & { data: Lessons; booking: string | null }) {
  const [focus, setFocus] = useState(booking ?? "");
  const [date, setDate] = useState("");
  const mine = data.bookings.find((b) => b.id === focus);
  const fits = (l: Lessons["lessons"][number], b: Lessons["bookings"][number]) =>
    b.date === l.day && b.start <= l.start_hour && b.end >= l.end_hour;
  const lessons = data.lessons.filter(
    (l) => (!date || l.day === date) && (l.booking || !mine || fits(l, mine)),
  );
  return (
    <div className={s.cols}>
      <div className={s.stack}>
        <section className={s.banner}>
          <CardParticles />
          <Volleyball size={35} />
          <h2>Coach on court</h2>
          <p>One lesson per confirmed private booking. Coaching is paid separately at the venue.</p>
        </section>
        {manager && (
          <section className={s.box}>
            <h2>
              <Plus size={18} /> Offer a lesson
            </h2>
            <form
              className={s.form}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const values = Object.fromEntries(new FormData(f));
                if (
                  await act(
                    "publish",
                    { ...values, fee: Math.round(Number(values.fee) * 100) },
                    "Lesson published.",
                  )
                )
                  f.reset();
              }}
            >
              <label>
                Coach name
                <input required minLength={2} maxLength={48} name="name" />
              </label>
              <label>
                Date
                <input type="date" name="day" required min={today} max={addDays(today, 30)} />
              </label>
              <div className={s.pair}>
                {["start", "end"].map((field, index) => (
                  <label key={field}>
                    {index ? "End" : "Start"}
                    <select name={field} defaultValue={9 + index}>
                      {Array.from({ length: 48 }, (_, i) => (
                        <option key={i} value={(i + index) / 2}>
                          {formatHour((i + index) / 2)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <label>
                Lesson fee (₱)
                <input type="number" name="fee" required min={0} max={100000} step=".01" />
              </label>
              <small>
                Choose 1 to 7 hours during private court time. Publishing a lesson leaves the court available
                for booking.
              </small>
              <button disabled={busy} className={s.primary}>
                Publish lesson
              </button>
            </form>
          </section>
        )}
        {!staff && (
          <section className={s.box}>
            <h2>Match my booking</h2>
            <div className={s.form}>
              <label>
                Private court
                <select
                  value={mine?.id ?? ""}
                  onChange={(e) => {
                    setFocus(e.target.value);
                    setDate("");
                  }}
                >
                  <option value="">All available times</option>
                  {data.bookings.map((b) => (
                    <option value={b.id} key={b.id}>
                      {short(b.date)} · {b.court} · {formatHour(b.start)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              Choose an existing booking or book the court first. A coach is reserved only after you confirm
              the lesson.
            </p>
          </section>
        )}
      </div>
      <section className={s.box}>
        <div className={s.row}>
          <h2>
            <CalendarDays size={19} /> Lessons
          </h2>
          <small>Philippine time</small>
        </div>
        {!mine && (
          <div className={s.choices}>
            <button aria-pressed={!date} onClick={() => setDate("")}>
              All dates
            </button>
            {Array.from(new Set(data.lessons.map((l) => l.day))).map((d) => (
              <button key={d} aria-pressed={date === d} onClick={() => setDate(d)}>
                {short(d)}
              </button>
            ))}
          </div>
        )}
        {!lessons.length && (
          <p>No matching lessons. Check another booking or ask the front desk about availability.</p>
        )}
        {lessons.map((l) => {
          const available = data.bookings.filter((b) => fits(l, b) && (!mine || b.id === mine.id));
          const past =
            bookingTime(l.day, l.start_hour) <= Date.now();
          return (
            <article className={s.line} key={l.id}>
              <div className={s.row}>
                <strong>{l.coach}</strong>
                <b className={s.tag}>{money(l.fee / 100)}</b>
              </div>
              <p>
                {short(l.day)} · {formatHour(l.start_hour)} – {formatHour(l.end_hour)}
              </p>
              {l.booking ? (
                <>
                  <b>
                    Reserved · {l.court}
                    {staff && " · " + l.customer}
                  </b>
                  {!past && (
                    <button
                      className={s.danger}
                      disabled={busy}
                      onClick={() =>
                        act(
                          "release",
                          { id: l.id, booking: l.booking },
                          "Lesson cancelled.",
                          "Cancel this lesson and keep the court booking?",
                        )
                      }
                    >
                      Cancel lesson
                    </button>
                  )}
                </>
              ) : past ? (
                <small>Already started</small>
              ) : staff ? (
                manager ? (
                  <button
                    disabled={busy}
                    className={s.secondary}
                    onClick={() => act("remove", { id: l.id }, "Lesson removed.", "Remove this time slot?")}
                  >
                    Remove slot
                  </button>
                ) : (
                  <small>Available</small>
                )
              ) : available.length ? (
                available.map((b) => (
                  <button
                    className={s.primary}
                    key={b.id}
                    disabled={busy}
                    onClick={() =>
                      act(
                        "reserve",
                        { id: l.id, booking: b.id, fee: l.fee },
                        "Lesson reserved.",
                        "Add " +
                          l.coach +
                          " to " +
                          b.court +
                          " on " +
                          short(l.day) +
                          " for " +
                          money(l.fee / 100) +
                          " payable at the venue?",
                      )
                    }
                  >
                    Add to {b.court} · {formatHour(b.start)}
                  </button>
                ))
              ) : (
                <Link
                  className={s.secondary}
                  href={
                    "/book?date=" +
                    l.day +
                    "&start=" +
                    l.start_hour +
                    "&duration=" +
                    (l.end_hour - l.start_hour)
                  }
                >
                  Find a private court ↗
                </Link>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}

export function RewardDesk({ data, manager, staff, busy, act }: Actions & { data: Rewards }) {
  const { wallet, rewards, claims } = data;
  return (
    <div className={s.cols}>
      <div className={s.stack}>
        <section className={s.banner}>
          <CardParticles />
          <Gift size={35} />
          <h2>{staff ? "Reward desk" : wallet.balance + " points"}</h2>
          <p>
            Earn 1 point per ₱100 of completed, fully paid bookings and linked pickup purchases after refunds.
          </p>
          {!staff && (
            <strong>
              {wallet.earned} earned · {wallet.spent} used or reserved
            </strong>
          )}
        </section>
        {manager && (
          <section className={s.box}>
            <h2>New reward</h2>
            <form
              className={s.form}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (await act("publish", Object.fromEntries(new FormData(form)), "Reward published."))
                  form.reset();
              }}
            >
              <label>
                Reward name
                <input name="name" minLength={2} maxLength={64} required />
              </label>
              <label>
                Point cost
                <input type="number" name="cost" min={1} max={1000000} required />
              </label>
              <button className={s.primary} disabled={busy}>
                Publish reward
              </button>
            </form>
          </section>
        )}
        <section className={s.box}>
          <h2>{staff ? "Ready for pickup" : "My rewards"}</h2>
          {!claims.length && <p>No reward claims yet.</p>}
          {claims.map((c) => (
            <article key={c.id} className={s.line}>
              <strong>
                {c.name} · {c.cost} pts
              </strong>
              {staff ? (
                <form
                  className={s.form}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    await act(
                      "deliver",
                      { id: c.id, code: new FormData(form).get("code") },
                      "Reward collected.",
                      "Confirm pickup of " + c.name + " by " + c.player + "?",
                    );
                  }}
                >
                  <label>
                    {c.player} · Pickup code
                    <input required autoComplete="off" name="code" maxLength={10} minLength={10} />
                  </label>
                  <button className={s.primary} disabled={busy}>
                    Verify and collect
                  </button>
                </form>
              ) : c.fulfilled ? (
                <small>Collected</small>
              ) : (
                <>
                  <p>Show this code at the front desk</p>
                  <code className={s.code}>{c.code}</code>
                  <button
                    className={s.danger}
                    disabled={busy}
                    onClick={() =>
                      act(
                        "cancel",
                        { id: c.id },
                        "Points returned.",
                        "Cancel this reward and return the points?",
                      )
                    }
                  >
                    Cancel claim
                  </button>
                </>
              )}
            </article>
          ))}
        </section>
      </div>
      <section className={s.box}>
        <h2>Reward catalog</h2>
        {!rewards.length && <p>There are no active rewards yet.</p>}
        {rewards.map((r) => {
          const held = claims.some((c) => c.reward === r.id && !c.fulfilled);
          return (
            <article className={s.line} key={r.id}>
              <div className={s.row}>
                <strong>{r.name}</strong>
                <b className={s.tag}>{r.cost} pts</b>
              </div>
              {manager ? (
                <button
                  className={s.danger}
                  disabled={busy}
                  onClick={() =>
                    act(
                      "retire",
                      { id: r.id },
                      "Reward retired.",
                      "Stop new claims? Existing claims will remain valid.",
                    )
                  }
                >
                  Retire reward
                </button>
              ) : (
                !staff && (
                  <>
                    <progress aria-label={r.name} value={Math.max(0, wallet.balance)} max={r.cost} />
                    <button
                      className={s.primary}
                      disabled={busy || held || wallet.balance < r.cost}
                      onClick={() =>
                        act(
                          "claim",
                          { id: r.id },
                          "Your pickup code is ready.",
                          "Reserve " + r.name + " for " + r.cost + " points?",
                        )
                      }
                    >
                      {held
                        ? "Pickup pending"
                        : wallet.balance < r.cost
                          ? r.cost - wallet.balance + " more points needed"
                          : "Claim reward"}
                    </button>
                  </>
                )
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
