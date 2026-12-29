"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, ListOrdered, Package, QrCode, ShoppingBasket } from "lucide-react";
import { formatDate, TIME_ZONE } from "@/lib/booking";
import { dayKey } from "@/lib/pos";
import { paddleStackPath } from "@/lib/paddle-stack";
import { StaffAce } from "./courtside";
import { StaffNotifications } from "./staff-notifications";
import styles from "./overview.module.css";

const manilaTime = new Intl.DateTimeFormat("en-PH", {
  timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true,
});

function message(pending: number, overdue: number, lowStock: number, ready: boolean, reviewsReady: boolean) {
  if (!ready) return "Some checks are unavailable. Refresh to try again.";
  const payments = !reviewsReady ? "Payment reviews are unavailable."
    : pending ? `${pending} ${pending === 1 ? "payment needs" : "payments need"} review${overdue ? ` (${overdue} overdue)` : ""}.` : "";
  const stock = lowStock ? `${lowStock} ${lowStock === 1 ? "item is" : "items are"} running low.` : "";
  if (!payments && stock) return `${stock} Check Inventory.`;
  return [payments, stock].filter(Boolean).join(" ") || "All clear! No payments to review or items to restock.";
}

type Props = {
  firstName?: string;
  initialTime: number;
  date: string;
  onDate: (date: string) => void;
  bookCourtHref: string;
  calendarOnly: boolean;
  pending: number;
  overdue: number;
  lowStock: number;
  ready: boolean;
  reviewsReady: boolean;
  onSale: () => void;
  onReports: () => void;
  onPayments: () => void;
  onInventory: () => void;
};

export function OverviewWelcome({ firstName, initialTime, date, onDate, bookCourtHref, calendarOnly,
  pending, overdue, lowStock, ready, reviewsReady, onSale, onReports, onPayments, onInventory }: Props) {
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
  const scene = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const today = date === dayKey(new Date(now));
  return <>
    <header className={styles.welcome}>
      <div>
        <div className={styles.when}>
          <label className={styles.picker}>
            <CalendarDays size={14} aria-hidden="true" />
            {formatDate(date, { weekday: "long", month: "long", day: "numeric", year: today ? undefined : "numeric" })}
            <ChevronDown size={14} aria-hidden="true" />
            <input type="date" aria-label="Report date" value={date} onChange={event => onDate(event.target.value)} />
          </label>
          {today && <span>{manilaTime.format(now)}</span>}
        </div>
        <h1>{today ? <>Good {scene}{firstName && <>, <strong>{firstName}</strong></>}!</> : "Daily overview"}</h1>
      </div>
      <StaffNotifications />
    </header>
    <section className={styles.frontDesk} aria-label="Front desk">
      <div className={styles.briefing}>
        <StaffAce scene={scene} />
        <div className={styles.message}>
          <strong>Ace</strong>
          <p>{message(pending, overdue, lowStock, ready, reviewsReady)}</p>
        </div>
      </div>
      <div className={styles.actionHeader}>
        <h2>Quick actions</h2>
        <button type="button" className={styles.link} onClick={onReports}>
          Financial overview <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.shortcuts}>
        <button type="button" onClick={onSale}>
          <span><ShoppingBasket aria-hidden="true" /></span>New sale
        </button>
        <Link href={bookCourtHref}>
          <span><CalendarDays aria-hidden="true" /></span>{calendarOnly ? "Calendar" : "Book court"}
        </Link>
        <Link href={paddleStackPath} prefetch={false}>
          <span><ListOrdered aria-hidden="true" /></span>Paddle Stack
        </Link>
        <button type="button" onClick={onPayments} aria-label={pending ? `Review court payments, ${pending} pending` : "Review court payments"}>
          <span><QrCode aria-hidden="true" />{pending > 0 && <b data-urgent={overdue > 0}>{pending}</b>}</span>Payments
        </button>
        <button type="button" onClick={onInventory} aria-label={lowStock ? `Inventory, ${lowStock} running low` : "Inventory"}>
          <span><Package aria-hidden="true" />{lowStock > 0 && <b>{lowStock}</b>}</span>Inventory
        </button>
      </div>
    </section>
  </>;
}
