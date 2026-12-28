"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate } from "@/lib/booking";
import { monthLabel, paymentMethods } from "@/lib/finance";
import type { FinancialSummary } from "@/lib/money";
import { peso } from "@/lib/pos";
import { WorkspaceSkeleton } from "./workspace-skeleton";
import styles from "./money.module.css";

export function FinancialOverview({ period, onTransactions }: {
  period: string;
  onTransactions: () => void;
}) {
  const [result, setResult] = useState<FinancialSummary | null>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/staff/financial-summary?period=${period}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const summary: FinancialSummary = await response.json();
        if (!controller.signal.aborted) setResult(summary);
      } catch {
        if (!controller.signal.aborted) setResult(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [period, retry]);

  const summary = result;
  if (summary === undefined) return <WorkspaceSkeleton view="reports" heading={false} />;
  if (!summary) return <div className="error-message" role="alert">
    Couldn’t load the financial overview.{" "}
    <button type="button" className="text-link" onClick={() => {
      setResult(undefined);
      setRetry(value => value + 1);
    }}>Try again</button>
  </div>;

  const { revenue, expenses, manager, courtDue } = summary;
  const month = period.slice(0, 7);
  const monthly = period === month;
  return <>
    <section className="console-panel" aria-labelledby="money-period">
      <div className="panel-heading">
        <h2 id="money-period">{monthly ? monthLabel(month) : formatDate(period)}</h2>
        {!monthly && <button type="button" className="overview-panel-link" onClick={onTransactions}>
          View transactions <ArrowUpRight size={15} aria-hidden="true" />
        </button>}
        {monthly && manager && <Link className="text-link" href={`/admin/finance?month=${month}&view=revenue`}>
          Revenue by source
        </Link>}
      </div>
      <dl className={styles.totals}>
        <div><dt>Payments received</dt><dd>{peso(revenue.received)}</dd></div>
        <div><dt>Refunds</dt><dd>{peso(revenue.refunded)}</dd></div>
        <div><dt>Net collections</dt><dd>{peso(revenue.net)}</dd></div>
        <div><dt><Link className="text-link" href={`/staff/expenses?month=${month}`}>
          {manager ? "Expenses" : "Your drawer expenses"}
        </Link></dt><dd>{peso(expenses)}</dd></div>
      </dl>
    </section>
    <div className={styles.columns}>
      <section className="console-panel">
        <div className="panel-heading"><h2>Payment methods</h2></div>
        {revenue.methods.length ? <dl className={styles.list}>
          {revenue.methods.map(row => <div key={row.method}>
            <dt>{paymentMethods[row.method]}</dt><dd>{peso(row.net)}</dd>
          </div>)}
        </dl> : <p className="panel-empty-note">No payments or refunds in this period.</p>}
        <p className={styles.note}>Payments less refunds, grouped by the date each was recorded.</p>
      </section>
      <section className="console-panel">
        <div className="panel-heading"><h2>Outstanding balances</h2></div>
        <dl className={styles.list}>
          <div><dt>Court bookings</dt><dd>{peso(courtDue)}</dd></div>
        </dl>
        <p className={styles.note}>Still due on confirmed bookings by play date.</p>
      </section>
    </div>
  </>;
}
