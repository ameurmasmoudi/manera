import "server-only";
import { getStore, type Item, type Profile, type SuggestedOutfit, type TasteVersion, type Wear } from "@/lib/store";
import { compactItemLine, itemName } from "@/lib/items";
import { chipCounts } from "@/lib/feedback";
import { overused, rarelyUsed } from "./usage";
import { seasonFor, weatherSeasons } from "@/lib/context/season";
import { getWeather, weatherLine, type Weather } from "@/lib/context/weather";
import type { SEASONS } from "@/lib/tag-schema";

/**
 * Builds the per-request context block (docs/agent-design.md, Q3).
 * CODE decides what the agent sees:
 *   - only available items (laundry, lent, stored... never reach the agent),
 *   - items for the current season (falls back to everything if that leaves too few),
 *   - weather fetched by the server, not by a tool call,
 *   - a wardrobe summary and recent suggestions, so it knows the whole picture cheaply,
 *   - what was worn lately and how past outfits were rated (step 4), so it learns within a request.
 */

/** If season filtering leaves fewer items than this, use all available items instead. */
const MIN_POOL = 12;
const RECENT_SUGGESTIONS = 10;
const RATED_SHOWN = 12;
const WEARS_SHOWN = 7;

export type StylistContext = {
  /** The text block appended to the system prompt. */
  text: string;
  /** Structured data the tools need (evaluate_outfit checks the weather; repeats need today's date). */
  weather: Weather | null;
  /** Profile.coldOffset, for the weather check. */
  coldOffset: number;
  today: string;
};

/** `weather` overrides the live forecast (evals use fixed weather per case). */
export async function buildStylistContext(now = new Date(), opts: { weather?: Weather | null } = {}): Promise<StylistContext> {
  const store = getStore();
  const [profile, items, outfits, wears, [taste]] = await Promise.all([
    store.getProfile(), store.listItems(), store.listOutfits(60), store.listWears(WEARS_SHOWN), store.listTasteVersions(1),
  ]);
  const season = seasonFor(now, profile.location?.lat ?? null);
  const weather = "weather" in opts
    ? opts.weather ?? null
    : profile.location ? await getWeather(profile.location.lat, profile.location.lon) : null;
  const coldOffset = profile.coldOffset ?? 0;
  // The same "as it feels to them" range the weather check uses.
  const feels = weather
    ? weatherSeasons(Math.min(weather.nowC, Math.round((weather.minC + weather.maxC) / 2)) + coldOffset, weather.maxC + coldOffset)
    : [];
  return {
    text: renderContext({ profile, taste, items, outfits, wears, season, weatherSeasons: feels, weather: weatherLine(weather), now }),
    weather,
    coldOffset,
    today: now.toISOString().slice(0, 10),
  };
}

const NOT_WEARABLE: Record<Exclude<Item["status"], "available">, string> = {
  laundry: "in the laundry: can't be used",
  lent: "lent to someone: can't be used",
  repair: "at the repair shop: can't be used",
  stored: "packed away: can't be used until the user unpacks it",
  retired: "retired", // filtered out before use
};

/** `alsoSeasons`: what today's weather feels like (weatherSeasons), on top of the calendar season. */
export function wardrobePool(items: Item[], season: (typeof SEASONS)[number], alsoSeasons: (typeof SEASONS)[number][] = []): Item[] {
  const available = items.filter((i) => i.status === "available");
  const wanted = new Set([season, ...alsoSeasons]);
  const inSeason = available.filter((i) => i.tags.seasons.some((s) => wanted.has(s)));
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
  /** Current taste profile version, if one exists yet. */
  taste?: TasteVersion;
  items: Item[];
  /** Newest first. Only the latest few are shown; older ones only count toward ratings. */
  outfits: SuggestedOutfit[];
  wears: Wear[];
  season: (typeof SEASONS)[number];
  /** What today's weather feels like to the user (weatherSeasons), if known. */
  weatherSeasons?: (typeof SEASONS)[number][];
  weather: string;
  now: Date;
}): string {
  const { profile, taste, items, outfits, wears, season, weather, now } = input;
  const feelsLike = input.weatherSeasons ?? [];
  const pool = wardrobePool(items, season, feelsLike);
  const names = new Map(items.map((i) => [i.id, itemName(i.tags)]));
  const pieces = (ids: string[]) => ids.map((id) => names.get(id) ?? "deleted item").join(", ");

  const recent = outfits.length
    ? outfits.slice(0, RECENT_SUGGESTIONS).map((o) => `- ${o.title} (outfit_id ${o.id}): ${pieces(o.itemIds)}`).join("\n")
    : "none yet";

  const rated = outfits.filter((o) => o.feedback).slice(0, RATED_SHOWN);
  const counts = chipCounts(rated);
  const feedback = rated.length
    ? [
        ...rated.map((o) => {
          const f = o.feedback!;
          const details = [f.chips.join(", "), f.note && `"${f.note}"`].filter(Boolean).join(" · ");
          return `- ${f.rating.toUpperCase()}: ${o.title} (${o.method.color}, ${o.method.silhouette}): ${pieces(o.itemIds)}${details ? ` → ${details}` : ""}`;
        }),
        counts.length ? `Patterns: ${counts.map(([c, n]) => `${c} ×${n}`).join(", ")}` : "",
      ].filter(Boolean).join("\n")
    : "no ratings yet";

  const today = now.toISOString().slice(0, 10);
  const label = (i: Item) => `${i.id} (${itemName(i.tags)})`;
  // Owned but not on the list: so "my linen shirt" gets "it's a summer piece" or "it's in the wash",
  // not a silent swap. Retired items are gone for good and stay out.
  const elsewhere = items
    .filter((i) => !pool.includes(i) && i.status !== "retired")
    .map((i) => `- ${i.id}: ${itemName(i.tags)}${i.nickname ? ` "${i.nickname}"` : ""} → ${
      i.status === "available" ? `off-season (${i.tags.seasons.join("/")} piece): usable if the user asks for it` : NOT_WEARABLE[i.status]
    }`)
    .join("\n");
  const rare = rarelyUsed(pool, outfits, wears, today);
  const heavy = overused(items, outfits).filter((i) => pool.includes(i));
  const usage = [
    rare.length ? `Rarely used lately: ${rare.map(label).join(", ")}. Small edge only: if one fits the request as well as the alternatives, pick it. Never force one in.` : "",
    heavy.length ? `Suggested a lot lately: ${heavy.map(label).join(", ")}. Prefer an alternative when it works as well.` : "",
  ].filter(Boolean).join("\n") || "Nothing stands out.";

  const worn = wears.length
    ? wears.map((w) => `- ${w.wornOn}: ${pieces(w.itemIds)}`).join("\n") +
      "\n(Logging is optional, so this list is incomplete.)"
    : "nothing logged";

  return `# About the user
Style in their words: ${profile.styleLine || "not written yet (infer from the wardrobe)"}
Body and fit notes: ${profile.bodyNotes || "none given"}
${coldLine(profile.coldOffset ?? 0)}
${taste
  ? `Taste profile (learned from their ratings, wears and inspo, plus their own edits):
- Core: ${taste.core}
- Current mood: ${taste.mood}
- Avoid: ${taste.avoid}`
  : "Taste profile: not built yet (it grows from ratings). Go by the style line and the wardrobe."}

# Today
Date: ${now.toISOString().slice(0, 10)} (${now.toLocaleDateString("en", { weekday: "long", timeZone: "UTC" })}) · Season: ${season}${feelsLike.length && !(feelsLike.length === 1 && feelsLike[0] === season) ? ` (the weather feels like ${feelsLike.join("/")} to them)` : ""} · Weather: ${weather}

# Wardrobe (available items for this season, one per line: id | type | colors | fit | formality, warmth | pattern, material, texture | description)
${pool.length ? pool.map(compactItemLine).join("\n") : "EMPTY: the user has not added any available items yet. Tell them to add clothes first."}

# Owned but not on the list above
${elsewhere || "nothing"}

Summary: ${wardrobeSummary(items)}

# Wardrobe usage (computed from suggestions and wears)
${usage}

# Recently worn (loose rule: avoid items worn in the last 3 days unless asked or nothing else works)
${worn}

# Feedback on past outfits (lean toward what was rated good, away from what was rated bad)
${feedback}

# Recent suggestions, newest first (avoid repeating these combinations; for follow-up edits, replaces = the outfit_id here)
${recent}`;
}

/** How the user feels the cold, in words the stylist acts on. The weather check applies the same numbers. */
export function coldLine(offset: number): string {
  if (offset === 0) return "Feels the cold: like most people.";
  if (offset < 0) return `Feels the cold: gets cold easily. Dress them as if it were ${-offset}°C colder than the forecast: warmer layers sooner.`;
  return `Feels the cold: runs warm. Dress them as if it were ${offset}°C warmer than the forecast: lighter layers sooner (an overshirt or light jacket instead of a heavy one). Below about 13°C (real forecast) they still wear an outer layer, just a light one; running warm never means no layer at all.`;
}
