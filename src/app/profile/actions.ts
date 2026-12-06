"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { getSession } from "@/lib/data";
import { playerHomePath, playerProfilePath, playerProfileSchema } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";

export async function savePlayerProfile(formData: FormData): Promise<{ error?: string }> {
  const { user, staff } = await getSession();
  if (!user || staff) return { error: "Sign in with a player account to update your profile." };

  const details = playerProfileSchema.safeParse({
    nickname: formData.get("nickname"), bio: formData.get("bio"),
    skill_level: formData.get("skill_level") || null,
    playing_hand: formData.get("playing_hand") || null,
    avatar_data: null,
  });
  if (!details.success) return { error: "Check your nickname, bio, skill level, and playing hand." };

  const photo = formData.get("photo");
  let avatar: string | null | undefined = formData.get("removePhoto") === "true" ? null : undefined;
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 400_000) return { error: "Choose a smaller profile photo." };
    try {
      const input = sharp(await photo.arrayBuffer(), { limitInputPixels: 4_194_304 });
      const { format } = await input.metadata();
      if (format !== "jpeg" && format !== "png" && format !== "webp") {
        return { error: "Choose a JPEG, PNG, or WebP profile photo." };
      }
      const resized = await input.rotate().resize(256, 256, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
      avatar = `data:image/webp;base64,${resized.toString("base64")}`;
    } catch {
      return { error: "We couldn’t open that photo. Try another image." };
    }
  }

  const db = await createClient();
  const { nickname, bio, skill_level, playing_hand } = details.data;
  const { error } = await db.from("player_profiles").upsert({
    user_id: user.id, nickname, bio, skill_level, playing_hand,
    ...(avatar !== undefined ? { avatar_data: avatar } : {}),
  });
  if (error) return { error: "We couldn’t save your profile. Please try again." };
  revalidatePath(playerHomePath);
  revalidatePath(playerProfilePath);
  return {};
}

export async function signOutPlayer() {
  const db = await createClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  redirect(error ? `${playerProfilePath}?signout=failed` : "/login");
}
