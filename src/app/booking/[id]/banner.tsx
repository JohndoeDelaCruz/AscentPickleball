import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import styles from "@/components/booking-layout.module.css";

export function DetailBanner() {
  return (
    <header className={styles.banner}>
      <h1>Booking <em>details</em></h1>
      <div className={styles.actions}>
        <Link href="/my-bookings/all">
          <ArrowLeft size={17} aria-hidden="true" />
          All bookings
        </Link>
        <Link href="/court-rules">
          Court rules <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
