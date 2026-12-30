"use client";

import { CardParticles } from "./card-particles";
import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { formatDate, localDate, TIME_ZONE } from "@/lib/booking";
import { AcePortrait, type CourtsideScene } from "./courtside";
import styles from "./dashboard-welcome.module.css";

const manilaTime = new Intl.DateTimeFormat("en-PH", {
  timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true,
});

type Props = {
  firstName?: string;
  initialTime: number;
  report?: { date: string; onDate: (date: string) => void };
  control: ReactNode;
  scene?: CourtsideScene;
  message: ReactNode;
  messageLink?: ReactNode;
  actionLink: ReactNode;
  children: ReactNode;
};

export function DashboardWelcome({ firstName, initialTime, report, control, scene, message, messageLink, actionLink, children }: Props) {
  const [now, setNow] = useState(initialTime);
  useEffect(() => {
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const time = Date.now();
      setNow(time);
      timer = window.setTimeout(tick, 60000 - time % 60000);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const hour = (new Date(now).getUTCHours() + 8) % 24;
  const daypart = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const currentDate = localDate(new Date(now));
  const date = report?.date ?? currentDate;
  const today = date === currentDate;
  const dateLabel = <>
    <CalendarDays size={14} aria-hidden="true" />
    {formatDate(date, { weekday: "long", month: "long", day: "numeric", year: today ? undefined : "numeric" })}
  </>;
  return <>
    <header className={styles.welcome}>
      <div>
        <div className={styles.when}>
          {report ? <label className={styles.picker}>
            {dateLabel}
            <ChevronDown size={14} aria-hidden="true" />
            <input type="date" aria-label="Report date" value={date} onChange={event => report.onDate(event.target.value)} />
          </label> : <time dateTime={date} className={styles.picker}>{dateLabel}</time>}
          {today && <span>{manilaTime.format(now)}</span>}
        </div>
        <h1>{today ? <>Good {daypart}{firstName && <>, <strong>{firstName}</strong></>}!</> : "Daily overview"}</h1>
      </div>
      {control}
    </header>
    <section className={styles.frontDesk} aria-label={report ? "Front desk" : "Player overview"}>
      <div className={styles.briefing}>
        <CardParticles variant="badge" />
        <AcePortrait scene={scene ?? daypart} />
        <div className={styles.message}>
          <div className={styles.messageHeading}><strong>Ace</strong>{messageLink}</div>
          <p>{message}</p>
        </div>
      </div>
      <div className={styles.actionHeader}>
        <h2>Quick actions</h2>
        {actionLink}
      </div>
      <nav className={styles.shortcuts} aria-label="Quick actions">
        {children}
      </nav>
    </section>
  </>;
}
