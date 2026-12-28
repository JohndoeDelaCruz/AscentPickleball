import { z } from "zod";

export const skillLevels = {
  beginner: { label: "Beginner", doublesRating: "2.000–2.499" },
  novice: { label: "Novice", doublesRating: "2.500–2.999" },
  low_intermediate: { label: "Low Intermediate", doublesRating: "3.000–3.499" },
  high_intermediate: { label: "High Intermediate", doublesRating: "3.500–3.999" },
  advanced: { label: "Advanced", doublesRating: "4.000+" },
} as const;

export type SkillLevel = keyof typeof skillLevels;
export type SavedSkillLevel = SkillLevel | "intermediate";

export function normalizeSkillLevel(level: SavedSkillLevel): SkillLevel {
  return level === "intermediate" ? "low_intermediate" : level;
}

export const savedSkillLevelSchema = z.union([
  z.enum(Object.keys(skillLevels) as SkillLevel[]),
  z.literal("intermediate"),
]).transform(normalizeSkillLevel);
