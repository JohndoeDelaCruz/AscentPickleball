"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Badge, Gift, IdCard, RefreshCw, Trophy, UsersRound, Volleyball } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { titles, type Actions, type ClubProps, type Responses, type View } from "@/lib/ascent-club";
import { Modal } from "../modal";
import { Events } from "./events";
import { Partners, Coaching, RewardDesk } from "./services";
import { AchievementSnapshot } from "./achievement-events";
import { AchievementCollection } from "./achievement-collection";
import { PlayerStudio } from "./studio";
import css from "./club.module.css";

const icons = {
  player: IdCard,
  partners: UsersRound,
  events: Trophy,
  coaching: Volleyball,
  rewards: Gift,
  wrapped: Badge,
};
const all = Object.keys(titles) as View[];
const staffViews: View[] = ["events", "coaching", "rewards"];
type Confirm = { text: string; answer: (ok: boolean) => void };

export function Club(props: ClubProps) {
  const params = useSearchParams();
  const views = props.staff ? staffViews : all;
  const query = params.get("view") as View;
  const view = views.includes(query) ? query : views[0];
  const base = props.staff ? "/staff/club" : "/club";
  return (
    <div className={css.club}>
      <header className={css.top}>
        <div>
          <h1>Ascent Club</h1>
          <p>
            {props.staff ? "Manage events, lessons and reward pickups." : "Your game, on and off the court."}
          </p>
        </div>
        <Link href={props.staff ? "/staff/paddle-stack" : "/open-play"}>
          {props.staff ? "Paddle Stack" : "Open play"} ↗
        </Link>
      </header>
      <nav className={css.tabs} aria-label="Ascent Club">
        {views.map((key) => {
          const Icon = icons[key];
          return (
            <Link
              key={key}
              href={base + "?view=" + key}
              aria-current={key === view ? "page" : undefined}
              prefetch={false}
            >
              <Icon size={17} />
              {titles[key]}
            </Link>
          );
        })}
      </nav>
      <Section
        key={view}
        collection={!props.staff && params.get("view") === "achievements"}
        {...props}
        view={view}
        booking={params.get("booking")}
      />
    </div>
  );
}

function Section({
  view,
  booking,
  collection,
  ...props
}: ClubProps & { view: View; booking: string | null; collection: boolean }) {
  const [period, setPeriod] = useState(props.today.slice(0, 7));
  const [data, setData] = useState<Responses[View]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, ask] = useState<Confirm>();
  const generation = useRef(0);
  const pending = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const read = useCallback(async () => {
    const request = ++generation.current;
    const db = createClient();
    const [{ data: result, error }, recognition] = await Promise.all([
      db.rpc("club_screen", { p_view: view, p_period: view === "wrapped" ? period : null }),
      view === "player" ? db.rpc("paddle_stack_my_recognition", { p_include_titles: true }) : null,
    ]);
    if (request !== generation.current) return;
    if (error || !result) {
      setError(
        error?.code === "PGRST202"
          ? "Ascent Club needs database migration 081."
          : "Couldn’t load this section. Try refreshing.",
      );
    } else {
      setData(
        view === "player"
          ? {
              ...result,
              sessionTitles: recognition?.data?.titles?.length,
              kudos: recognition?.data?.total_kudos,
            }
          : result,
      );
      setError("");
    }
  }, [period, view]);
  useEffect(() => {
    void read();
    const reload = () => {
      if (
        !document.hidden &&
        !pending.current &&
        ["events", "partners", "rewards", "coaching"].includes(view)
      )
        void read();
    };
    const interval = view === "events" ? setInterval(reload, 30000) : undefined;
    document.addEventListener("visibilitychange", reload);
    return () => {
      generation.current++;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [read, view]);
  const act: Actions["act"] = async (op, args, success, question) => {
    if (pending.current) return false;
    if (question && !(await new Promise<boolean>((answer) => ask({ text: question, answer })))) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error } = await createClient().rpc("club_action", {
        p_view: view,
        p_action: op,
        p_payload: args,
      });
      await read();
      if (error) {
        setError(
          error.message.startsWith("Club: ")
            ? error.message.slice(6)
            : "Couldn’t save. Check your details and try again.",
        );
        return false;
      }
      setNotice(success);
      return true;
    } finally {
      pending.current = false;
      setBusy(false);
      requestAnimationFrame(() => feedback.current?.scrollIntoView({ block: "nearest" }));
    }
  };
  const actions = { ...props, busy, act };
  function answer(ok: boolean) {
    confirm?.answer(ok);
    ask(undefined);
  }
  return (
    <>
      <div ref={feedback} className={css.feedback}>
        {error ? (
          <p role="alert">
            {error} <button onClick={() => void read()}>Retry</button>
          </p>
        ) : notice ? (
          <p role="status">
            {notice} <button onClick={() => setNotice("")}>Dismiss</button>
          </p>
        ) : null}
      </div>
      {!data && !error && <p role="status">Loading {collection ? "achievements" : titles[view]}…</p>}
      {data && (
        <>
          {view === "events" && <Events {...actions} data={data as Responses["events"]} />}
          {view === "coaching" && (
            <Coaching {...actions} data={data as Responses["coaching"]} booking={booking} />
          )}
          {view === "rewards" && <RewardDesk {...actions} data={data as Responses["rewards"]} />}
          {view === "partners" && <Partners {...actions} data={data as Responses["partners"]} />}
          {view === "player" && <AchievementSnapshot stats={data as Responses["player"]} />}
          {collection && <AchievementCollection stats={data as Responses["player"]} />}
          {!collection && (view === "player" || view === "wrapped") && (
            <PlayerStudio
              {...props}
              stats={data as Responses["player"]}
              wrapped={view === "wrapped"}
              period={period}
              change={(p) => {
                if (p !== period) {
                  setData(undefined);
                  setPeriod(p);
                }
              }}
            />
          )}
          <button
            className={css.refresh}
            disabled={busy}
            onClick={() => {
              setNotice("");
              void read();
            }}
          >
            <RefreshCw size={15} /> Refresh {collection ? "achievements" : titles[view].toLowerCase()}
          </button>
        </>
      )}
      {confirm && (
        <Modal title="Confirm action" onClose={() => answer(false)}>
          <p>{confirm.text}</p>
          <div className={css.buttons}>
            <button className={css.primary} onClick={() => answer(true)}>
              Confirm
            </button>
            <button className={css.secondary} onClick={() => answer(false)}>
              Go back
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
