import { z } from "zod";
import { FEEDBACK_CHIPS, RATINGS, type Item, type SuggestedOutfit } from "@/lib/store/types";

/** Shared by the rating API and the agent's record_feedback tool. */
export const feedbackSchema = z.object({
  rating: z.enum(RATINGS),
  chips: z.array(z.enum(FEEDBACK_CHIPS)).max(FEEDBACK_CHIPS.length).default([]),
  note: z.string().trim().max(500).default(""),
});

/** YYYY-MM-DD and a real calendar date. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)), "Invalid date");

/**
 * After "I wore this", the app suggests which pieces go in the laundry (the user confirms).
 * Clothes that touch skin, yes. Shoes, coats and accessories rarely get washed after one wear.
 */
export function suggestLaundry(item: Pick<Item, "status" | "tags">): boolean {
  return item.status === "available" && ["top", "bottom", "full_body"].includes(item.tags.category);
}

/** "too boring" ×3: code counts the chips so the agent sees patterns, not just single ratings. */
export function chipCounts(outfits: SuggestedOutfit[]): [chip: string, count: number][] {
  const counts = new Map<string, number>();
  for (const o of outfits) for (const c of o.feedback?.chips ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
