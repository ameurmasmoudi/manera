import type { Item, SuggestedOutfit, Wear } from "@/lib/store/types";

/**
 * Wardrobe usage, computed by code so the agent works with the WHOLE wardrobe,
 * not the same five pieces (or the pieces that look most like the user's inspo).
 *
 *   rarely used → a small edge only. Not wearing something can mean it's less loved,
 *                 but the user added it because they want to wear it.
 *   overused    → suggested again and again lately: prefer an alternative when one works as well.
 */

export const RARE_AFTER_DAYS = 30;
export const RARE_LOOKBACK = 20; // suggestions
export const RARE_SHOWN = 5;
export const OVERUSE_WINDOW = 10; // suggestions
export const OVERUSE_COUNT = 3;

/** Shoes are few on purpose, so they're never "rare" or "overused". */
const COUNTED = new Set(["top", "bottom", "full_body", "outerwear", "accessory"]);
const CORE = new Set(["top", "bottom", "full_body"]);

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/**
 * Available items not worn in 30+ days and not suggested in the last 20 outfits.
 * Least recently used first (never used comes first), capped so it stays a nudge.
 */
export function rarelyUsed(pool: Item[], outfits: SuggestedOutfit[], wears: Wear[], today: string): Item[] {
  const lastWorn = new Map<string, string>();
  for (const w of wears) for (const id of w.itemIds) if (!lastWorn.has(id) || w.wornOn > lastWorn.get(id)!) lastWorn.set(id, w.wornOn);
  const recentlySuggested = new Set(outfits.slice(0, RARE_LOOKBACK).flatMap((o) => o.itemIds));
  const lastSuggested = new Map<string, string>();
  for (const o of outfits) for (const id of o.itemIds) if (!lastSuggested.has(id)) lastSuggested.set(id, o.createdAt.slice(0, 10));

  const lastUsed = (i: Item) => [lastWorn.get(i.id), lastSuggested.get(i.id)].filter(Boolean).sort().pop() ?? "";
  return pool
    .filter((i) => COUNTED.has(i.tags.category) && !recentlySuggested.has(i.id))
    .filter((i) => !lastWorn.has(i.id) || daysBetween(lastWorn.get(i.id)!, today) >= RARE_AFTER_DAYS)
    .sort((a, b) => lastUsed(a).localeCompare(lastUsed(b)))
    .slice(0, RARE_SHOWN);
}

/**
 * Main pieces in 3+ of the last 10 suggestions, when the user has real alternatives
 * (2+ other available items in the same category). With two pairs of trousers, repeats are unavoidable.
 */
export function overused(items: Item[], outfits: SuggestedOutfit[], excludeOutfitId?: string): Item[] {
  const window = outfits.filter((o) => o.id !== excludeOutfitId).slice(0, OVERUSE_WINDOW);
  const counts = new Map<string, number>();
  for (const o of window) for (const id of new Set(o.itemIds)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const available = items.filter((i) => i.status === "available");
  return available.filter((i) => {
    if (!CORE.has(i.tags.category) || (counts.get(i.id) ?? 0) < OVERUSE_COUNT) return false;
    const alternatives = available.filter((x) => x.id !== i.id && x.tags.category === i.tags.category).length;
    return alternatives >= 2;
  });
}
