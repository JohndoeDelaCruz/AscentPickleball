import Link from "next/link";
import { ClipboardList, ShieldCheck, LockKeyhole, UserRound, Mail } from "lucide-react";
import { GuidePage } from "@/components/guide-page";
import type { Metadata } from "next";
import { getVenue } from "@/lib/data";
export const metadata: Metadata = { title: "Privacy policy" };
export default async function Privacy() {
  const { venue } = await getVenue();
  const sections = [
    { id: "information-we-collect", title: "Information we collect", icon: ClipboardList, content: (
      <>
        <p>
          When you create an account, we collect your email address and name.
          When you reserve a court, we also collect your mobile number,
          reservation details, and any GCash payment reference you submit. Staff
          also records payment methods, worker names, and operational notes for
          the venue’s private daily logs and finance reports.
        </p>
      </>
    ) },
    { id: "how-we-use-your-information", title: "How we use your information", icon: ShieldCheck, content: (
      <>
        <p>
          We use these details to manage accounts, reserve court time, verify
          payments, provide booking updates, and respond to questions. Payment
          records also support staff sales reports and recordkeeping. Payment
          verification is performed by venue staff. The website does not collect
          card information, GCash PINs, or one-time passwords.
        </p>
      </>
    ) },
    { id: "storage-and-access", title: "Storage and access", icon: LockKeyhole, content: (
      <>
        <p>
          Account and booking information is stored using Supabase. You can
          access your own reservations. Authorized venue staff can access
          reservation details to operate the courts and verify payments. Session
          cookies keep you signed in.
        </p>
      </>
    ) },
    { id: "your-choices", title: "Your choices", icon: UserRound, content: (
      <>
        <p>
          You can delete your account in Account settings. Contact Ascent staff
          to request access to or correction of your account information. Some reservation or payment
          records may need to be retained for operational or recordkeeping
          purposes.
        </p>
      </>
    ) },
    { id: "contact", title: "Contact", icon: Mail, content: (
      <>
        <p>
          {venue.email ? (
            <>
              For privacy questions and account requests, email{" "}
              <a
                href={`mailto:${venue.email}`}
                style={{ textDecoration: "underline" }}
              >
                {venue.email}
              </a>
              .
            </>
          ) : (
            "Please contact Ascent staff directly for privacy questions or account requests. Contact details will be added here before reservations open."
          )}
        </p>
      </>
    ) },
  ];
  return (
    <GuidePage label="Privacy policy" sections={sections} footer={<Link href="/terms">Terms of Service</Link>}>
      <h1>Privacy <em>policy</em></h1>
      <p>
          How Ascent Pickleball uses information you share through this website.
        </p>
    </GuidePage>
  );
}
