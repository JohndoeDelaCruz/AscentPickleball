import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data";
import { localDate } from "@/lib/booking";
import { Club } from "@/components/club/club";

export const metadata = { title: "Ascent Club", robots: { index: false, follow: false } };
export default async function StaffClub() {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/staff/club");
  if (!staff) redirect("/club");
  return (
    <Suspense fallback={<p>Loading Ascent Club…</p>}>
      <Club staff manager={role === "owner" || role === "manager"} today={localDate()} name="Club staff" />
    </Suspense>
  );
}
