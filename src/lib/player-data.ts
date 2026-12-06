import "server-only";

import { cache } from "react";
import { emptyPlayerProfile, playerProfileSchema } from "./player";
import { createClient } from "./supabase/server";

export const getPlayerProfile = cache(async (userId: string) => {
  const db = await createClient();
  const { data, error } = await db.from("player_profiles")
    .select("nickname,bio,skill_level,playing_hand,avatar_data").eq("user_id", userId).maybeSingle();
  if (error) return { profile: emptyPlayerProfile, available: false };
  if (!data) return { profile: emptyPlayerProfile, available: true };
  const result = playerProfileSchema.safeParse(data);
  return result.success
    ? { profile: result.data, available: true }
    : { profile: emptyPlayerProfile, available: false };
});
