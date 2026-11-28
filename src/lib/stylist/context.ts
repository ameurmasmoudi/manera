import "server-only";
import { getStore, type Item, type Profile, type SuggestedOutfit } from "@/lib/store";
import { compactItemLine, itemName } from "@/lib/items";
import { seasonFor } from "@/lib/context/season";
import { getWeather, weatherLine } from "@/lib/context/weather";
import type { SEASONS } from "@/lib/tag-schema";

/**
 * Builds the per-request context block (docs/agent-design.md, Q3).
 * CODE decides what the agent sees:
 *   - only available items (laundry, lent, stored... never reach the agent),
 *   - items for the current season (falls back to everything if that leaves too few),
 *   - weather fetched by the server, not by a tool call,
 *   - a wardrobe summary and recent suggestions, so it knows the whole picture cheaply.
 */

/** If season filtering leaves fewer items than this, use all available items instead. */
const MIN_POOL = 12;

export async function buildStylistContext(now = new Date()): Promise<string> {
  const store = getStore();
  const [profile, items, outfits] = await Promise.all([store.getProfile(), store.listItems(), store.listOutfits(10)]);
  const season = seasonFor(now, profile.location?.lat ?? null);
  const weather = profile.location ? await getWeather(profile.location.lat, profile.location.lon) : null;
  return renderContext({ profile, items, outfits, season, weather: weatherLine(weather), now });
}

export function wardrobePool(items: Item[], season: (typeof SEASONS)[number]): Item[] {
  const available = items.filter((i) => i.status === "available");
  const inSeason = available.filter((i) => i.tags.seasons.includes(season));
  return inSeason.length >= MIN_POOL ? inSeason : available;
}

export function wardrobeSummary(items: Item[]): string {
  const available = items.filter((i) => i.status === "available");
  if (available.length === 0) return "The wardrobe is empty.";
  const byCategory = new Map<string, number>();
  for (const i of available) byCategory.set(i.tags.category, (byCategory.get(i.tags.category) ?? 0) + 1);
  const counts = [...byCategory].map(([c, n]) => `${n} ${c}`).join(", ");
  const unavailable = items.length - available.length;
  const missingCategories = ["top", "bottom", "shoes", "outerwear"].filter((c) => !byCategory.has(c));
  return [
    `${available.length} available items: ${counts}.`,
    unavailable ? `${unavailable} unavailable right now (laundry, lent, stored...).` : "",
    missingCategories.length ? `No available ${missingCategories.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
}

export function renderContext(input: {
  profile: Profile;
  items: Item[];
  outfits: SuggestedOutfit[];
  season: (typeof SEASONS)[number];
  weather: string;
  now: Date;
}): string {
  const { profile, items, outfits, season, weather, now } = input;
  const pool = wardrobePool(items, season);
  const names = new Map(items.map((i) => [i.id, itemName(i.tags)]));

  const recent = outfits.length
    ? outfits.map((o) => `- ${o.title}: ${o.itemIds.map((id) => names.get(id) ?? "deleted item").join(", ")}`).join("\n")
    : "none yet";

  return `# About the user
Style in their words: ${profile.styleLine || "not written yet (infer from the wardrobe)"}
Body and fit notes: ${profile.bodyNotes || "none given"}
Taste profile: ${profile.tasteProfile || "not built yet (it grows from ratings later)"}

# Today
Date: ${now.toDateString()} · Season: ${season} · Weather: ${weather}

# Wardrobe (available items for this season, one per line: id | type | colors | fit | formality, warmth | pattern, material, texture | description)
${pool.length ? pool.map(compactItemLine).join("\n") : "EMPTY: the user has not added any available items yet. Tell them to add clothes first."}

Summary: ${wardrobeSummary(items)}

# Recent suggestions (avoid repeating these combinations)
${recent}`;
}
