/**
 * Types shared with the backend, imported from ../src with `import type` only:
 * they are erased at build time, so Metro never bundles server code.
 */
export type { StylistUIMessage } from "@/lib/stylist/agent";
export type { OutfitView } from "@/lib/stylist/outfit-view";
export type { History, HistoryOutfit } from "@/lib/history";
export type {
  Item, ItemStatus, Reference, OutfitFeedback, Rating, FeedbackChip, Profile, Taste, TasteVersion,
} from "@/lib/store/types";
export type { TaggedItem } from "@/lib/tag-schema";

// Values (not types) can't come from ../src, so the few lists the UI needs are copied here.
// Keep them in step with src/lib/tag-schema.ts and src/lib/store/types.ts.
export const CATEGORIES = ["top", "bottom", "outerwear", "shoes", "accessory", "full_body"] as const;
export const CUTS = ["slim", "regular", "straight", "relaxed", "boxy", "oversized", "tapered", "wide", "cropped", "flared"] as const;
export const FIT_ON_ME = ["tight", "regular", "relaxed", "oversized"] as const;
export const PATTERNS = ["none", "stripe", "check", "plaid", "houndstooth", "herringbone", "floral", "dots", "camo", "graphic", "other"] as const;
export const TEXTURES = ["smooth", "textured", "rough"] as const;
export const MATERIALS = [
  "cotton", "wool", "cashmere", "linen", "denim", "corduroy", "fleece", "knit",
  "leather", "suede", "canvas", "silk", "synthetic", "mesh", "rubber", "other",
] as const;
export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
export const ITEM_STATUSES = ["available", "laundry", "lent", "repair", "stored", "retired"] as const;
export const RATINGS = ["good", "bad", "nuance"] as const;
export const FEEDBACK_CHIPS = [
  "too formal", "too casual", "too boring", "too much", "colors off",
  "wrong for weather", "fit looks off", "not me", "love one piece",
] as const;
export const COLD_OFFSETS = [
  { value: -3, label: "I get cold easily" },
  { value: 0, label: "Normal" },
  { value: 3, label: "I run a bit warm" },
  { value: 6, label: "I run warm" },
] as const;

/** Item without the embedding: what the API sends. */
export type ApiItem = Omit<import("@/lib/store/types").Item, "embedding">;
export type ApiReference = Omit<import("@/lib/store/types").Reference, "embedding">;
export type Fit = (typeof FIT_ON_ME)[number];

/** "navy overshirt" (same as src/lib/items.ts). */
export function itemName(tags: { colors: { name: string }[]; subcategory: string }): string {
  return [tags.colors[0]?.name, tags.subcategory].filter(Boolean).join(" ");
}
