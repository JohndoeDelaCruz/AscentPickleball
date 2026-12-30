import { CardParticles } from "../card-particles";
import { useState } from "react";
import { CalendarDays, ChevronRight, Crown, Plus, Trophy } from "lucide-react";
import { addDays, formatDate } from "@/lib/booking";
import { standings, type Actions, type Competition, type Responses } from "@/lib/ascent-club";
import s from "./club.module.css";

const formats = { league: "Weekly league", round_robin: "Round robin", elimination: "Single elimination" };
const short = (day: string) => formatDate(day, { month: "short", day: "numeric" });
export function Events({ data, manager, staff, act, busy, today }: Actions & { data: Responses["events"] }) {
  const [selected, select] = useState("");
  const e = data.events.find((item) => item.id === selected) ?? data.events[0];
  return (
    <div className={s.cols}>
      <div className={s.stack}>
        <section className={s.banner}>
          <CardParticles />
          <Trophy size={36} />
          <h2>Match days</h2>
          <p>
            {manager
              ? "Create a tournament or weekly league, register teams and score each round."
              : "Register your team for a tournament or league and follow each round."}
          </p>
        </section>
        {manager && (
          <details className={s.box}>
            <summary>
              <Plus size={18} /> Create competition
            </summary>
            <form
              className={s.form}
              onSubmit={async (ev) => {
                ev.preventDefault();
                const form = ev.currentTarget;
                if (await act("create", Object.fromEntries(new FormData(form)), "Competition published.")) {
                  form.reset();
                  form.closest("details")!.open = false;
                }
              }}
            >
              <label>
                Event name
                <input name="name" minLength={2} maxLength={64} required />
              </label>
              <label>
                Format
                <select name="format">
                  {Object.entries(formats).map(([key, title]) => (
                    <option value={key} key={key}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start date
                <input type="date" name="starts" required min={today} defaultValue={today} />
              </label>
              <label>
                Team limit
                <input type="number" name="capacity" required min={2} max={16} defaultValue={8} />
              </label>
              <small>Leagues play one round per week. Reserve court time separately in the calendar.</small>
              <button className={s.primary} disabled={busy}>
                Publish event
              </button>
            </form>
          </details>
        )}
        <div className={s.list}>
          {data.events.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === e?.id}
              onClick={() => select(item.id)}
            >
              <span>
                <strong>{item.title}</strong>
                <small>
                  {short(item.starts)} · {formats[item.format]} · {item.state}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      </div>
      {!e ? (
        <section className={s.box}>
          <h2>Nothing scheduled yet</h2>
          <p>Upcoming draws and standings will appear here.</p>
        </section>
      ) : (
        <Draw key={e.id} {...{ e, act, manager, staff, busy }} />
      )}
    </div>
  );
}

function Draw({
  e,
  act,
  manager,
  staff,
  busy,
}: Pick<Actions, "act" | "manager" | "staff" | "busy"> & { e: Competition }) {
  const [picked, pick] = useState(0);
  const mine = e.teams.find((t) => t.mine);
  const event = e.id;
  const table = standings(e);
  const rounds = Array.from(new Set(e.games.map((g) => g.round_no)));
  const current = picked || e.games.find((g) => g.b && g.score_a === null)?.round_no || rounds.at(-1) || 1;
  const team = (id: string | null) => e.teams.find((t) => t.id === id)?.name ?? "Bye";
  const league = e.format === "league";
  const knockout = e.format === "elimination";
  return (
    <div className={s.stack}>
      <section className={s.box}>
        <div className={s.row}>
          <h2>{e.title}</h2>
          <b className={s.tag}>{e.state[0].toUpperCase() + e.state.slice(1)}</b>
        </div>
        <p>
          <CalendarDays size={15} /> {formatDate(e.starts)} · {formats[e.format]} · {e.teams.length}/
          {e.capacity} teams
        </p>
        {e.state === "open" && (
          <>
            <progress max={e.capacity} value={e.teams.length} aria-label="Registered teams" />
            {mine ? (
              <div className={s.row}>
                <strong>{mine.name}</strong>
                <button
                  className={s.secondary}
                  disabled={busy}
                  onClick={() => act("leave", { event }, "Team withdrawn.", "Withdraw your team?")}
                >
                  Withdraw
                </button>
              </div>
            ) : (
              (!staff || manager) &&
              e.teams.length < e.capacity && (
                <form
                  className={s.form}
                  onSubmit={async (ev) => {
                    ev.preventDefault();
                    const f = ev.currentTarget;
                    if (
                      await act(
                        manager ? "add" : "join",
                        { event, name: new FormData(f).get("name") },
                        "Team registered.",
                      )
                    )
                      f.reset();
                  }}
                >
                  <label>
                    Team name
                    <input name="name" required maxLength={40} minLength={2} placeholder="Team nickname" />
                  </label>
                  <small>Visible to signed-in players. Use a team name without contact details.</small>
                  <button className={s.primary} disabled={busy}>
                    {manager ? "Add a team" : "Register my team"}
                  </button>
                </form>
              )
            )}
            {e.teams.map((t) => (
              <div className={s.rule} key={t.id}>
                <strong>{t.name}</strong>
                {manager && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      act("remove", { event, entry: t.id }, "Team removed.", "Remove " + t.name + "?")
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            {manager && (
              <button
                className={s.primary}
                disabled={busy || e.teams.length < 2}
                onClick={() =>
                  act(
                    "start",
                    { event },
                    "Draw published.",
                    "Close registration and publish the draw in entry order?",
                  )
                }
              >
                Start competition
              </button>
            )}
          </>
        )}
        {e.state === "final" && (
          <div className={s.champion}>
            <CardParticles variant="badge" />
            <Crown /> {table[0].name} · Champions
          </div>
        )}
        {manager && ["open", "live"].includes(e.state) && (
          <button
            className={s.danger}
            disabled={busy}
            onClick={() =>
              act("cancel", { event }, "Event cancelled.", "End this competition without a winner?")
            }
          >
            Cancel event
          </button>
        )}
      </section>
      {e.games.length > 0 && (
        <>
          <section className={s.box}>
            <h2>{knockout ? "Elimination bracket" : league ? "Weekly fixtures" : "Matches"}</h2>
            <div className={s.choices}>
              {rounds.map((n) => (
                <button key={n} aria-pressed={current === n} onClick={() => pick(n)}>
                  {league ? "Week " : "Round "}
                  {n}
                  {league && " · " + short(addDays(e.starts, (n - 1) * 7))}
                </button>
              ))}
            </div>
            {e.games
              .filter((g) => g.round_no === current)
              .map((g) => {
                const scoring = manager && e.state === "live" && g.b && g.score_a === null;
                return (
                  <form
                    className={s.fixture}
                    key={g.id}
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      const f = new FormData(ev.currentTarget);
                      void act(
                        "score",
                        { event, fixture: g.id, a: f.get("a"), b: f.get("b") },
                        "Result saved.",
                        team(g.a) +
                          " " +
                          f.get("a") +
                          " – " +
                          f.get("b") +
                          " " +
                          team(g.b) +
                          ". Save this final score? It cannot be edited.",
                      );
                    }}
                  >
                    {(["a", "b"] as const).map((side) => {
                      const score = g[("score_" + side) as "score_a" | "score_b"];
                      const winner = !g.b
                        ? side === "a"
                        : score !== null && score > (side === "a" ? g.score_b! : g.score_a!);
                      return (
                        <div key={side} data-won={winner}>
                          <strong>{team(g[side])}</strong>
                          {scoring ? (
                            <input
                              type="number"
                              inputMode="numeric"
                              required
                              min={0}
                              max={99}
                              name={side}
                              aria-label={team(g[side]) + " score"}
                            />
                          ) : (
                            <b>
                              {winner && <Crown size={16} />} {score ?? "–"}
                            </b>
                          )}
                        </div>
                      );
                    })}
                    {scoring && (
                      <button className={s.secondary} disabled={busy}>
                        Save result
                      </button>
                    )}
                  </form>
                );
              })}
          </section>
          <section className={s.box}>
            <h2>{league ? "Season standings" : "Standings"}</h2>
            <div className={s.ranks}>
              <b>Team</b>
              <b>W</b>
              <b>L</b>
              <b>+/−</b>
            </div>
            {table.map((t, i) => (
              <div key={t.id} className={s.ranks}>
                <strong>
                  {i + 1}. {t.name}
                </strong>
                <b>{t.wins}</b>
                <span>{t.played - t.wins}</span>
                <span>{t.diff}</span>
              </div>
            ))}
            <small>
              {knockout ? "Furthest round first. " : ""}Sorted by wins, point difference, points scored, then
              registration order.
            </small>
          </section>
        </>
      )}
    </div>
  );
}
