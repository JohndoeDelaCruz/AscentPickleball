"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { getSession } from "@/lib/data";
import { playerHomePath, playerPhotoSettings, playerProfilePath, playerProfileSchema } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";

const playerProfileUpdateSchema = playerProfileSchema.extend({
  nickname: playerProfileSchema.shape.nickname.min(1),
});

async function resizePhoto(
  file: FormDataEntryValue | null,
  { label, width, height, maxUploadBytes, maxDataLength }: (typeof playerPhotoSettings)[keyof typeof playerPhotoSettings],
): Promise<{ data?: string; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return {};
  if (file.size > maxUploadBytes) return { error: `Choose a smaller ${label}.` };
  try {
    const source = sharp(await file.arrayBuffer(), { limitInputPixels: 4_194_304 });
    const { format } = await source.metadata();
    if (format !== "jpeg" && format !== "png" && format !== "webp") {
      return { error: `Choose a JPEG, PNG, or WebP ${label}.` };
    }
    const cropped = source.rotate().resize(width, height, { fit: "cover" });
    const encode = async (quality: number) =>
      `data:image/webp;base64,${(await cropped.webp({ quality }).toBuffer()).toString("base64")}`;
    for (const quality of [82, 65, 50, 35, 20, 10]) {
      const data = await encode(quality);
      if (data.length <= maxDataLength) return { data };
    }
    return { error: `Choose a smaller ${label}.` };
  } catch {
    return { error: `We couldn’t open that ${label}. Try another image.` };
  }
}

export async function savePlayerProfile(formData: FormData): Promise<{ error?: string }> {
  const { user, staff } = await getSession();
  if (!user || staff) return { error: "Sign in with a player account to update your profile." };

  const enteredName = formData.get("nickname");
  const details = playerProfileUpdateSchema.safeParse({
    nickname: typeof enteredName === "string" ? enteredName.replace(/\s+/g, " ") : enteredName,
    bio: formData.get("bio"),
    skill_level: formData.get("skill_level") || null,
    playing_hand: formData.get("playing_hand") || null,
    avatar_data: null,
  });
  if (!details.success) return { error: "Check your name, bio, skill level, and playing hand." };

  const [photo, coverPhoto] = await Promise.all([
    resizePhoto(formData.get("photo"), playerPhotoSettings.avatar),
    resizePhoto(formData.get("coverPhoto"), playerPhotoSettings.cover),
  ]);
  const photoError = photo.error ?? coverPhoto.error;
  if (photoError) return { error: photoError };
  const avatar = photo.data ?? (formData.get("removePhoto") === "true" ? null : undefined);
  const cover = coverPhoto.data ?? (formData.get("removeCoverPhoto") === "true" ? null : undefined);

  const db = await createClient();
  const { nickname, bio, skill_level, playing_hand } = details.data;
  const { error } = await db.from("player_profiles").upsert({
    user_id: user.id, nickname, bio, skill_level, playing_hand,
    ...(avatar !== undefined ? { avatar_data: avatar } : {}),
    ...(cover !== undefined ? { cover_data: cover } : {}),
  });
  if (error) return { error: "We couldn’t save your profile. Please try again." };
  revalidatePath(playerHomePath);
  revalidatePath(playerProfilePath);
  return {};
}
