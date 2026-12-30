import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data";
import { getPlayerProfile } from "@/lib/player-data";
import { localDate } from "@/lib/booking";
import { skillLevels, normalizeSkillLevel } from "@/lib/skill-level";
import layout from "@/components/player-page.module.css";
import { Club } from "@/components/club/club";

export const metadata = { title: "Ascent Club", robots: { index: false, follow: false } };
export default async function ClubPage() {
  const { user, staff } = await getSession();
  if (!user) redirect("/login?next=/club");
  if (staff) redirect("/staff/club");
  const { profile } = await getPlayerProfile(user.id);
  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <Suspense fallback={<p>Loading Ascent Club…</p>}>
        <Club
          today={localDate()}
          staff={false}
          manager={false}
          name={profile.nickname || "Ascent player"}
          avatar={profile.avatar_data}
          level={
            profile.skill_level ? skillLevels[normalizeSkillLevel(profile.skill_level)].label : undefined
          }
        />
      </Suspense>
    </main>
  );
}
