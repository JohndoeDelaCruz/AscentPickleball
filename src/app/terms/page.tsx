import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms for using the Ascent Pickleball website, making reservations, and joining open play.",
};

export default function TermsPage() {
  return (
    <main id="main" className="container content-page narrow">
      <div className="page-heading">
        <h1>Terms of Service</h1>
        <p>
          These terms apply when you use the Ascent Pickleball website or make a
          reservation through it.
        </p>
      </div>
      <div className="prose">
        <h2>Your account</h2>
        <p>
          Use accurate contact information so staff can reach you about your
          reservations. Keep your sign-in details secure, and contact Ascent
          staff if you suspect someone else is using your account.
        </p>

        <h2>Reservations and payments</h2>
        <p>
          Private court reservations and open-play spots are subject to
          availability. Check your selected date, time, player limit, and total
          before you submit a reservation. Follow the payment instructions for
          your reservation. Staff verify submitted GCash payments before
          confirming bookings. If you pay a reservation fee, settle the
          remaining balance at the venue before you play.
        </p>

        <h2>Cancellations and refunds</h2>
        <p>
          Review the current cancellation and refund details in the{" "}
          <Link href="/#faq">booking FAQ</Link>. Contact Ascent staff for help
          with a specific reservation.
        </p>

        <h2>At the courts</h2>
        <p>
          Follow the <Link href="/court-rules">court rules</Link> for arrival
          times, player limits, equipment rentals, and safe play. Ascent staff
          may suspend play due to rain or unsafe court conditions.
        </p>

        <h2>Privacy and contact</h2>
        <p>
          See our <Link href="/privacy">Privacy Policy</Link> for how we handle
          your information and how to delete your account. For questions about
          these terms, use the <Link href="/#visit">venue contact details</Link>.
        </p>
      </div>
    </main>
  );
}
