import layout from "@/components/player-page.module.css";
import Link from "next/link";
import { DetailBanner } from "./banner";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession, getVenue } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BookingDetail } from "@/components/booking-detail";
import { isPastSlot } from "@/lib/booking";
import type { Booking } from "@/lib/types";
export const metadata: Metadata = { title: "Booking details" };
export default async function BookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/booking/${id}`)}`);
  const { venue, ready } = await getVenue();
  if (!ready) notFound();
  const supabase = await createClient();
  await supabase.rpc("expire_unpaid_holds");
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) notFound();
  const b = data as Booking;
  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <DetailBanner />
      {b.user_id === user.id && b.booking_type === "court" && b.status === "confirmed" &&
        !isPastSlot(b.booking_date, b.start_hour + b.duration - 1) &&
        <Link href={`/club?view=coaching&booking=${b.id}`} className="text-link">Find coaching for this booking →</Link>}
      <BookingDetail customer booking={b} venue={venue} owner={b.user_id === user.id} />
    </main>
  );
}
