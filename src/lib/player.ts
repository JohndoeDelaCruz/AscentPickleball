import { z } from "zod";
import { isPlayerBoardPath } from "./paddle-stack";

export const playerHomePath = "/my-bookings";
export const playerBookingsPath = "/my-bookings/all";
export const playerProfilePath = "/profile";
export const playerAccountPath = "/account";
export const playerOpenPlayPath = "/book?play=open";

export function isPlayerPath(path: string) {
  return [playerHomePath, playerBookingsPath, playerProfilePath, playerAccountPath, "/book"].includes(path)
    || path.startsWith("/booking/") || isPlayerBoardPath(path);
}

export const playerSkills = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

export const playerHands = { left: "Left-handed", right: "Right-handed" } as const;

export const playerProfileSchema = z.object({
  nickname: z.string().trim().max(24),
  bio: z.string().trim().max(120),
  skill_level: z.enum(["beginner", "intermediate", "advanced"]).nullable(),
  playing_hand: z.enum(["left", "right"]).nullable(),
  avatar_data: z.string().max(98304).regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/).nullable(),
});

export type PlayerProfile = z.infer<typeof playerProfileSchema>;

export const emptyPlayerProfile: PlayerProfile = {
  nickname: "", bio: "", skill_level: null, playing_hand: null, avatar_data: null,
};
