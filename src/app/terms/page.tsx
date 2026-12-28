import { UserRound, CalendarDays, ReceiptText, MapPin, ShieldCheck } from "lucide-react";
import { GuidePage } from "@/components/guide-page";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms for using the Ascent Pickleball website, making reservations, and joining open play.",
};

export default function TermsPage() {
  const sections = [
    { id: "your-account", title: "Your account", icon: UserRound, content: (
      <>
        <p>
          Use accurate contact information so staff can reach you about your
          reservations. Keep your sign-in details secure, and contact Ascent
          staff if you suspect someone else is using your account.
        </p>
      </>
    ) },
    { id: "reservations-and-payments", title: "Reservations and payments", icon: CalendarDays, content: (
      <>
        <p>
          Private court reservations and open-play spots are subject to
          availability. Check your selected date, time, player limit, and total
          before you submit a reservation. Follow the payment instructions for
          your reservation. Staff verify submitted GCash payments before
          confirming bookings. If you pay a reservation fee, settle the
          remaining balance at the venue before you play.
        </p>
      </>
    ) },
    { id: "cancellations-and-refunds", title: "Cancellations and refunds", icon: ReceiptText, content: (
      <>
        <p>
          Review the current cancellation and refund details in the{" "}
          <Link href="/#faq">booking FAQ</Link>. Contact Ascent staff for help
          with a specific reservation.
        </p>
      </>
    ) },
    { id: "at-the-courts", title: "At the courts", icon: MapPin, content: (
      <>
        <p>
          Follow the <Link href="/court-rules">court rules</Link> for arrival
          times, player limits, equipment rentals, and safe play. Ascent staff
          may suspend play due to rain or unsafe court conditions.
        </p>
      </>
    ) },
    { id: "privacy-and-contact", title: "Privacy and contact", icon: ShieldCheck, content: (
      <>
        <p>
          See our <Link href="/privacy">Privacy Policy</Link> for how we handle
          your information and how to delete your account. For questions about
          these terms, use the <Link href="/#visit">venue contact details</Link>.
        </p>
      </>
    ) },
  ];
  return (
    <GuidePage label="Terms of Service" sections={sections} footer={<Link href="/privacy">Privacy policy</Link>}>
      <h1>Terms of <em>service</em></h1>
      <p>
          These terms apply when you use the Ascent Pickleball website or make a
          reservation through it.
        </p>
    </GuidePage>
  );
}
