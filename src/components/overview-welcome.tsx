"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, ListOrdered, Package, QrCode, ShoppingBasket } from "lucide-react";
import { paddleStackPath } from "@/lib/paddle-stack";
import { DashboardWelcome } from "./dashboard-welcome";
import { StaffNotifications } from "./staff-notifications";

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
  return (
    <DashboardWelcome firstName={firstName} initialTime={initialTime} report={{ date, onDate }}
      control={<StaffNotifications />} message={message(pending, overdue, lowStock, ready, reviewsReady)}
      actionLink={<button type="button" onClick={onReports}>
        Financial overview <ArrowUpRight size={14} aria-hidden="true" />
      </button>}>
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
    </DashboardWelcome>
  );
}
