import type { Item, SuggestedOutfit, Wear } from "@/lib/store/types";
import type { Weather } from "@/lib/context/weather";
import { NEUTRAL_COLORS } from "@/lib/tag-schema";
import { groupHues, hexToHsl, hueDistance, hueSpread, meanHue } from "@/lib/color";
import { itemName } from "@/lib/items";
import { validateOutfit } from "./validate";
import { overused } from "./usage";

/**
 * evaluate_outfit (build step 7): the playbook checks from docs/playbook.md, section 2, done by code.
 *
 * Generate → verify: the model is good at taste, bad at counting degrees on a color wheel
 * or remembering what was worn on Tuesday. Code checks those, the model decides how to fix.
 *
 * Severity:
 *   fix  → must change (unknown/unavailable items, exact outfit worn in the last 3 days)
 *   warn → fix it, or keep it on purpose and say why in the reasoning
 *   note → FYI. Shoe issues are always notes: shoes never fail an outfit.
 */

export type Severity = "fix" | "warn" | "note";
export type Check =
  | "items" | "color" | "formality" | "pattern" | "texture" | "silhouette" | "weather" | "repeat" | "shoes";
export type Issue = { severity: Severity; check: Check; message: string };
export type Evaluation = {
  verdict: "fix" | "warn" | "ok";
  issues: Issue[];
  /** Checks that ran and found nothing: tells the model what it can stop worrying about. */
  passed: Check[];
  /** What the outfit really is. propose_outfit uses these when the claimed labels don't match. */
  detected?: { color: string; silhouette: string | null };
};

export type EvaluateInput = {
  itemIds: string[];
  /** The whole wardrobe (ids are resolved here, unavailable items are caught here). */
  items: Item[];
  colorMethod: string;
  silhouetteMethod: string;
  /** Target formality for the occasion, when the agent knows it. */
  formality?: { min: number; max: number };
  weather: Weather | null;
  /** Profile.coldOffset: how the user feels the cold, in °C added to the forecast. */
  coldOffset?: number;
  wears: Wear[];
  /** Past suggestions, newest first. */
  outfits: SuggestedOutfit[];
  /** YYYY-MM-DD */
  today: string;
  /** Outfit id this one edits: comparing against it would always flag a repeat. */
  replaces?: string;
};

/** Repeats within this many days are "worn recently". The user isn't strict, so it's short. */
export const REPEAT_DAYS = 3;
const RECENT_SUGGESTIONS = 10;

const CLOTHES = new Set(["top", "bottom", "outerwear", "full_body"]);
const CORE = new Set(["top", "bottom", "full_body"]);
const LOOSE = new Set(["relaxed", "oversized"]);
const isLarge = (i: Item) => CLOTHES.has(i.tags.category);

export function evaluateOutfit(input: EvaluateInput): Evaluation {
  const errors = validateOutfit(input.itemIds, input.items);
  if (errors.length) {
    return { verdict: "fix", issues: errors.map((message) => ({ severity: "fix", check: "items", message })), passed: [] };
  }

  const byId = new Map(input.items.map((i) => [i.id, i]));
  const outfit = input.itemIds.map((id) => byId.get(id)!);
  const issues: Issue[] = [];
  const ran: Check[] = [];
  const run = (check: Check, found: Omit<Issue, "check">[]) => {
    ran.push(check);
    issues.push(...found.map((f) => ({ ...f, check })));
  };

  run("color", checkColor(outfit, input.colorMethod));
  run("formality", checkFormality(outfit, input.formality));
  run("pattern", checkPattern(outfit));
  run("texture", checkTexture(outfit, input.colorMethod));
  run("silhouette", checkSilhouette(outfit, input.silhouetteMethod));
  if (input.weather) run("weather", checkWeather(outfit, input.weather, input.coldOffset ?? 0, input.items));
  run("repeat", checkRepeat(outfit, input));
  run("shoes", checkShoes(outfit, input.formality));

  const { hued, groups } = colorAnalysis(outfit);
  const detected = { color: detectColorMethod(hued, groups), silhouette: detectSilhouette(outfit) };
  // A wrong label on a good outfit isn't a problem with the outfit: propose_outfit relabels it.
  // Only a real gap stays a warning: the colors have no clean method at all ("...(no clean method)").
  // Evals showed the agent spending most of its rounds re-checking just to fix labels.
  for (const issue of issues) {
    const label = issue.check === "color" ? detected.color : issue.check === "silhouette" ? detected.silhouette : null;
    if (issue.severity === "warn" && label && !label.includes("(") && issue.message.startsWith("Claimed")) {
      issue.severity = "note";
      issue.message = `${issue.message.split(" It reads as")[0]} Label only: it reads as ${label}, and propose_outfit will label it that way. No need to re-check for this.`;
    }
  }

  const failed = new Set(issues.filter((i) => i.severity !== "note").map((i) => i.check));
  const verdict = issues.some((i) => i.severity === "fix") ? "fix" : issues.some((i) => i.severity === "warn") ? "warn" : "ok";
  return { verdict, issues, passed: ran.filter((c) => !failed.has(c)), detected };
}

type Found = Omit<Issue, "check">[];
const warn = (message: string) => ({ severity: "warn" as const, message });
const note = (message: string) => ({ severity: "note" as const, message });
const fix = (message: string) => ({ severity: "fix" as const, message });
const names = (items: Item[]) => items.map((i) => itemName(i.tags)).join(", ");

// ---------- color ----------

type Swatch = { h: number; s: number; l: number; name: string; item: Item };

export function colorKind(method: string) {
  const m = method.toLowerCase();
  if (m.includes("split")) return "split";
  if (m.includes("complement")) return "complementary";
  if (m.includes("mono")) return "monochrome";
  if (m.includes("tonal") || m.includes("tone on tone")) return "tonal";
  if (m.includes("analog")) return "analogous";
  if (m.includes("accent")) return "neutral_accent";
  if (m.includes("neutral")) return "all_neutrals";
  return "unknown";
}

/**
 * What the colors actually are. Sent with every mismatch so the agent can simply relabel
 * a good outfit instead of guessing labels round after round.
 */
function detectColorMethod(hued: Swatch[], groups: Swatch[][]): string {
  const centers = groups.map((g) => meanHue(g.map((c) => c.h)));
  if (groups.length === 0) return hued.length >= 2 && hueSpread(hued.map((c) => c.h)) <= 35 ? "tonal" : "all neutrals";
  if (groups.length === 1) return hueSpread(hued.map((c) => c.h)) <= 35 ? "tonal" : "neutral + accent";
  if (groups.length === 2) {
    const d = hueDistance(centers[0], centers[1]);
    return d >= 140 ? "complementary" : d <= 90 ? "analogous" : "two unrelated accents (no clean method)";
  }
  return "several colors (no clean method)";
}

/** Shoes are left out on purpose: they're picked last and never fail an outfit. */
function colorAnalysis(outfit: Item[]) {
  const swatches: Swatch[] = outfit
    .filter((i) => i.tags.category !== "shoes")
    .flatMap((item) =>
      item.tags.colors
        .filter((c) => c.role !== "accent") // tiny details (a logo, stitching) don't define the outfit's colors
        .flatMap((c) => {
          const hsl = hexToHsl(c.hex);
          return hsl ? [{ ...hsl, name: c.name, item }] : [];
        }),
    );
  // "Hued" = has a visible hue, even if it counts as neutral (camel, navy, olive...). Grey/black/white don't.
  const hued = swatches.filter((c) => c.s >= 0.12 && c.l >= 0.08 && c.l <= 0.95);
  // "Chromatic" = a real color in the playbook's sense: not on the neutral list.
  const chromatic = hued.filter((c) => !NEUTRAL_COLORS.includes(c.name));
  const groups = groupHues(chromatic);
  return { swatches, hued, chromatic, groups };
}

export function checkColor(outfit: Item[], method: string): Found {
  const { swatches, hued, chromatic, groups } = colorAnalysis(outfit);
  const groupNames = (g: Swatch[][]) => g.map((x) => [...new Set(x.map((c) => c.name))].join("/")).join(", ");
  const found: Found = [];
  const reads = ` It reads as ${detectColorMethod(hued, groups)}: relabel it if the outfit is good, or change a piece.`;

  if (groups.length > 3) found.push(warn(`${groups.length} different colors (${groupNames(groups)}). Max 3 non-neutral colors.`));

  const farthest = (list: Swatch[]) => {
    let pair: [Swatch, Swatch] = [list[0], list[0]];
    for (const a of list) for (const b of list) if (hueDistance(a.h, b.h) > hueDistance(pair[0].h, pair[1].h)) pair = [a, b];
    return `${pair[0].name} and ${pair[1].name} are ${Math.round(hueDistance(pair[0].h, pair[1].h))}° apart`;
  };

  switch (colorKind(method)) {
    case "tonal":
      if (hued.length === 0) found.push(warn("Claimed tonal, but every piece is black/white/grey." + reads));
      else if (hueSpread(hued.map((c) => c.h)) > 35) found.push(warn(`Claimed tonal, but ${farthest(hued)}. Tonal = shades of one hue.` + reads));
      break;
    case "monochrome": {
      const lights = swatches.map((c) => c.l);
      if (hued.length && hueSpread(hued.map((c) => c.h)) > 20) found.push(warn(`Claimed monochrome, but ${farthest(hued)}.` + reads));
      else if (lights.length && Math.max(...lights) - Math.min(...lights) > 0.5)
        found.push(warn("Claimed monochrome, but it mixes very light and very dark pieces: that's contrast, not one color." + reads));
      break;
    }
    case "analogous":
      if (groups.length < 2) found.push(warn("Claimed analogous, but there's at most one non-neutral color." + reads));
      else if (hueSpread(groups.map((g) => meanHue(g.map((c) => c.h)))) > 90)
        found.push(warn(`Claimed analogous, but ${farthest(chromatic)}. Analogous colors are neighbors (within ~60-90°).` + reads));
      break;
    case "neutral_accent": {
      if (groups.length === 0) found.push(warn("Claimed neutral + accent, but there's no accent color." + reads));
      if (groups.length > 1) found.push(warn(`Claimed neutral + 1 accent, but there are ${groups.length} colors (${groupNames(groups)}).` + reads));
      if (groups.length === 1) {
        const accentItems = [...new Set(groups[0].map((c) => c.item))].filter(isLarge);
        if (accentItems.length >= 2)
          found.push(warn(`The "accent" covers ${names(accentItems)}: that's a main color, not an accent (aim for ~10%).`));
        else if (accentItems.length === 1)
          found.push(note(`The accent is a big piece (${names(accentItems)}). Fine, but a smaller accent reads closer to 60/30/10.`));
      }
      break;
    }
    case "all_neutrals":
      if (groups.length > 0) found.push(warn(`Claimed all neutrals, but ${groupNames(groups)} ${groups.length > 1 ? "are colors" : "is a color"}.` + reads));
      break;
    case "complementary": {
      const centers = groups.map((g) => meanHue(g.map((c) => c.h)));
      if (groups.length < 2 || hueSpread(centers) < 140)
        found.push(warn(`Claimed complementary, but there are no opposite colors${chromatic.length > 1 ? ` (${farthest(chromatic)})` : ""}. Opposites are ~180° apart.` + reads));
      break;
    }
    case "split": {
      const centers = groups.map((g) => meanHue(g.map((c) => c.h)));
      const ok = centers.some((base, i) => {
        const others = centers.filter((_, j) => j !== i);
        return others.filter((h) => hueDistance(base, h) >= 120 && hueDistance(base, h) <= 175).length >= 2;
      });
      if (!ok) found.push(warn("Claimed split-complementary, but the colors aren't one hue + the two neighbors of its opposite." + reads));
      break;
    }
    default:
      found.push(note(`Unknown color method "${method}": colors not verified.`));
  }
  return found;
}

// ---------- formality ----------

export function checkFormality(outfit: Item[], target?: { min: number; max: number }): Found {
  const clothes = outfit.filter(isLarge);
  if (clothes.length === 0) return [];
  const levels = clothes.map((i) => i.tags.formality);
  const spread = Math.max(...levels) - Math.min(...levels);
  const found: Found = [];
  if (spread >= 3) found.push(warn(`Formality ranges from ${Math.min(...levels)} to ${Math.max(...levels)}: too wide. Keep pieces within 1 level.`));
  else if (spread === 2) found.push(warn("2-level formality gap: OK only as a deliberate high-low look. If so, say it in the reasoning."));
  if (target) {
    const off = clothes.filter((i) => i.tags.formality < target.min || i.tags.formality > target.max);
    if (off.length) found.push(warn(`Outside the occasion's formality ${target.min}-${target.max}: ${off.map((i) => `${itemName(i.tags)} (${i.tags.formality})`).join(", ")}.`));
  }
  return found;
}

// ---------- pattern ----------

export function checkPattern(outfit: Item[]): Found {
  // A small, quiet pattern (micro-check) reads as a solid texture.
  const patterned = outfit.filter(
    (i) => i.tags.category !== "shoes" && i.tags.pattern !== "none" &&
      !(i.tags.pattern_scale === "small" && i.tags.pattern_intensity === "quiet"),
  );
  if (patterned.length > 2) return [warn(`${patterned.length} patterned pieces (${names(patterned)}). Default max is one.`)];
  if (patterned.length < 2) return [];
  const [a, b] = patterned.map((i) => i.tags);
  const problems = [
    a.pattern_scale === b.pattern_scale && "same scale",
    a.pattern_intensity === "bold" && b.pattern_intensity === "bold" && "both bold",
    !a.colors.some((c) => b.colors.some((d) => d.name === c.name)) && "no shared color",
  ].filter(Boolean);
  return problems.length
    ? [warn(`Two patterns (${names(patterned)}): ${problems.join(", ")}. They work when scales differ, one is quiet, and they share a color.`)]
    : [];
}

// ---------- texture ----------

export function checkTexture(outfit: Item[], colorMethod: string): Found {
  const clothes = outfit.filter(isLarge);
  if (clothes.length < 2) return [];
  if (clothes.every((i) => i.tags.texture === "smooth")) {
    const kind = colorKind(colorMethod);
    return [warn(kind === "tonal" || kind === "monochrome"
      ? "Tonal/monochrome with only smooth pieces looks flat: it needs a textured piece (knit, corduroy, suede...)."
      : "Every piece is smooth: mix in one textured piece.")];
  }
  return [];
}

// ---------- silhouette ----------

/** Uses each item's "fits me" value (user-confirmed), not its cut. */
/** What the silhouette actually is, from each item's "fits me". null for full-body or incomplete outfits. */
export function detectSilhouette(outfit: Item[]): string | null {
  const top = outfit.find((i) => i.tags.category === "top");
  const bottom = outfit.find((i) => i.tags.category === "bottom");
  const outer = outfit.find((i) => i.tags.category === "outerwear");
  if (!top || !bottom || outfit.some((i) => i.tags.category === "full_body")) return null;
  const topLoose = LOOSE.has(top.fitOnMe) || (outer ? LOOSE.has(outer.fitOnMe) : false);
  const bottomLoose = LOOSE.has(bottom.fitOnMe);
  if (outer?.tags.length === "long" && !LOOSE.has(top.fitOnMe) && !bottomLoose) return "long layer over column";
  if (topLoose && bottomLoose) return "relaxed all over";
  if (topLoose) return "loose top + slim bottom";
  if (bottomLoose) return "fitted top + wide bottom";
  return "straight and regular";
}

export function checkSilhouette(outfit: Item[], method: string): Found {
  if (outfit.some((i) => i.tags.category === "full_body")) return [];
  const top = outfit.find((i) => i.tags.category === "top");
  const bottom = outfit.find((i) => i.tags.category === "bottom");
  const outer = outfit.find((i) => i.tags.category === "outerwear");
  if (!top || !bottom) return [];

  const topLoose = LOOSE.has(top.fitOnMe) || (outer ? LOOSE.has(outer.fitOnMe) : false);
  const bottomLoose = LOOSE.has(bottom.fitOnMe);
  const fits = `top fits ${top.fitOnMe}${outer ? `, ${itemName(outer.tags)} fits ${outer.fitOnMe}` : ""}, bottom fits ${bottom.fitOnMe}`;
  const hasStructure =
    top.tags.length === "cropped" || (outer && !LOOSE.has(outer.fitOnMe)) ||
    outfit.some((i) => i.tags.category === "shoes" && i.tags.visual_weight === "heavy");
  const m = method.toLowerCase();
  const found: Found = [];
  const reads = ` It reads as ${detectSilhouette(outfit)}: relabel it if the outfit is good.`;

  if (m.includes("straight") || m.includes("regular") || m.includes("clean")) {
    if (topLoose || bottomLoose) found.push(warn(`Claimed straight and regular, but ${fits}.` + reads));
  } else if (m.includes("long") || m.includes("column")) {
    if (!outer || outer.tags.length !== "long") found.push(warn("Claimed long layer over a column, but there's no long outer layer." + reads));
    if (LOOSE.has(top.fitOnMe) || bottomLoose) found.push(warn(`Claimed long layer over a column, but the base isn't slim (${fits}).` + reads));
  } else if (m.includes("relaxed") || m.includes("loose all")) {
    if (!topLoose || !bottomLoose) found.push(warn(`Claimed relaxed all over, but ${fits}.` + reads));
  } else if (m.includes("fitted") || m.includes("wide")) {
    if (LOOSE.has(top.fitOnMe) || !bottomLoose) found.push(warn(`Claimed fitted top + wide bottom, but ${fits}.` + reads));
  } else if (m.includes("loose") || m.includes("slim")) {
    if (!topLoose || bottomLoose) found.push(warn(`Claimed loose top + slim bottom, but ${fits}.` + reads));
  } else {
    found.push(note(`Unknown silhouette method "${method}": not verified.`));
  }

  // Whatever the claim: loose everywhere with nothing to anchor it reads sloppy.
  if (topLoose && bottomLoose && !hasStructure)
    found.push(warn("Loose top and loose bottom with no structure: tuck the top, add a structured layer, or use chunkier shoes."));
  return found;
}

// ---------- weather ----------

/** Below this (°C, as it feels), an outfit needs an outer layer. Was 10: at 10-12°C people still want one. */
export const JACKET_BELOW_C = 13;

/** Warmth an outfit needs at a temperature, on the same 1-5 scale as item tags. */
export function warmthNeeded(tempC: number): number {
  if (tempC >= 24) return 1;
  if (tempC >= 18) return 2;
  if (tempC >= 12) return 3;
  if (tempC >= 5) return 4;
  return 5;
}

/**
 * `coldOffset` is the user's "how I feel the cold" setting (Profile.coldOffset): every threshold below
 * uses the temperature as it feels to them, e.g. +4 dresses a warm-blooded user for 14°C on a 10°C day.
 */
export function checkWeather(outfit: Item[], w: Weather, coldOffset = 0, wardrobe: Item[] = []): Found {
  const found: Found = [];
  const upper = outfit.filter((i) => ["top", "outerwear", "full_body"].includes(i.tags.category));
  // Warmest layer + 1 for layering. Rough, but it catches a tee in 4°C.
  const warmth = Math.min(5, Math.max(0, ...upper.map((i) => i.tags.warmth)) + (upper.length >= 2 ? 1 : 0));
  // Most of the day is spent between "now" and the daily average, not at the 4am minimum.
  const forecast = Math.min(w.nowC, Math.round((w.minC + w.maxC) / 2));
  const feels = forecast + coldOffset;
  // Whether a jacket is needed at all: running warm never removes it (no jacket at 10°C was too cold
  // in practice, Tunis, Dec 2026); getting cold easily brings it in sooner.
  const jacketFeels = forecast + Math.min(0, coldOffset);
  const hottest = w.maxC + coldOffset;
  const forThem = coldOffset ? " for them" : "";

  // Two levels off is not a style choice, it's the wrong outfit for the day: hard errors.
  // (A user test got "warmest hoodie + padded bomber" and "hoodie, no jacket" as the two options.)
  const needed = warmthNeeded(feels);
  if (warmth < needed - 1) found.push(fix(`Too light for ~${feels}°C${forThem} (warmth ${warmth}, needs about ${needed}). Add or swap a layer.`));
  if (warmth > needed + 1) found.push(fix(`Too warm for ~${feels}°C${forThem} (warmth ${warmth}, needs about ${needed}). Use a lighter layer or drop one.`));
  else if (hottest >= 22 && warmth > warmthNeeded(hottest) + 1) found.push(warn(`Too warm for ${hottest}°C${forThem} in the afternoon (warmth ${warmth}). Drop a layer or go lighter.`));
  if (jacketFeels < JACKET_BELOW_C && !outfit.some((i) => i.tags.category === "outerwear")) {
    // A hard error only when the wardrobe has a jacket that isn't too warm for the day: then there's no excuse.
    const usable = wardrobe.filter((i) => i.status === "available" && i.tags.category === "outerwear" && i.tags.warmth <= needed);
    const message = `No outerwear at ~${jacketFeels}°C${forThem}.`;
    found.push(usable.length
      ? fix(`${message} Add one: ${usable.map((i) => itemName(i.tags)).join(", ")} ${usable.length === 1 ? "works" : "work"} today${coldOffset > 0 ? " (a light one is enough, they run warm)" : ""}.`)
      : warn(`${message} No jacket in the wardrobe suits today: put it in "missing" with a workaround.`));
  }
  const shorts = outfit.filter((i) => i.tags.category === "bottom" && i.tags.length === "shorts");
  if (shorts.length && feels < 15) found.push(warn(`Shorts at ~${feels}°C${forThem}.`));

  const rainy = w.rainChance >= 50 || /rain|drizzle|thunder|snow/.test(w.summary);
  if (rainy) {
    const notRainProof = outfit.filter((i) => !i.tags.rain_ok);
    const clothes = notRainProof.filter((i) => i.tags.category !== "shoes");
    const shoes = notRainProof.filter((i) => i.tags.category === "shoes");
    if (clothes.length) found.push(warn(`${w.rainChance}% chance of rain and ${names(clothes)} ${clothes.length > 1 ? "don't" : "doesn't"} handle rain.`));
    if (shoes.length) found.push(note(`${names(shoes)} won't love the rain. Mention it, don't drop the outfit for it.`));
  }
  return found;
}

// ---------- repeats ----------

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
/** "Same outfit" = same main pieces. Swapping only the jacket or the shoes doesn't make it new. */
const coreKey = (ids: string[], byId: Map<string, Item>) =>
  ids.filter((id) => CORE.has(byId.get(id)?.tags.category ?? "")).sort().join("+");

export function checkRepeat(outfit: Item[], input: Pick<EvaluateInput, "items" | "wears" | "outfits" | "today" | "replaces">): Found {
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const key = coreKey(outfit.map((i) => i.id), byId);
  const found: Found = [];

  const recentWears = input.wears.filter((w) => {
    const d = daysBetween(w.wornOn, input.today);
    return d >= 0 && d <= REPEAT_DAYS;
  });
  const sameWear = recentWears.find((w) => coreKey(w.itemIds, byId) === key);
  if (sameWear) {
    found.push(fix(`The user wore this exact combination on ${sameWear.wornOn}. Change at least one main piece.`));
  } else {
    // Loose rule: single pieces worn recently are fine when needed, just not by default.
    const core = outfit.filter((i) => CORE.has(i.tags.category));
    const reworn = core.flatMap((i) => {
      const w = recentWears.find((x) => x.itemIds.includes(i.id));
      return w ? [`${itemName(i.tags)} (${w.wornOn})`] : [];
    });
    if (reworn.length) found.push(warn(`Worn in the last ${REPEAT_DAYS} days: ${reworn.join(", ")}. Loose rule: OK if nothing else works, then mention it.`));
  }

  const past = input.outfits.filter((o) => o.id !== input.replaces && coreKey(o.itemIds, byId) === key);
  const bad = past.find((o) => o.feedback?.rating === "bad");
  const loved = past.find((o) => o.feedback?.rating === "good");
  const recent = input.outfits.slice(0, RECENT_SUGGESTIONS).find((o) => past.includes(o));
  if (bad) {
    const why = [bad.feedback!.chips.join(", "), bad.feedback!.note].filter(Boolean).join(" · ");
    found.push(warn(`The user rated this combination bad ("${bad.title}"${why ? `: ${why}` : ""}). Change it.`));
  } else if (loved) {
    found.push(note(`A favorite: rated good as "${loved.title}". Fine to bring back now and then; call it a favorite.`));
  } else if (recent) {
    found.push(warn(`Suggested recently as "${recent.title}". Change a piece unless repeating it is the point.`));
  }

  // Same piece in outfit after outfit: the rest of the wardrobe gets ignored.
  const heavy = overused(input.items, input.outfits, input.replaces).filter((i) => outfit.includes(i));
  if (heavy.length) found.push(warn(`${names(heavy)}: in 3+ of the last 10 suggestions. Use an alternative if one works as well.`));
  return found;
}

// ---------- shoes (notes only) ----------

export function checkShoes(outfit: Item[], target?: { min: number; max: number }): Found {
  const shoes = outfit.find((i) => i.tags.category === "shoes");
  if (!shoes) return [note("No shoes picked. Pick them last from what's available.")];
  const clothes = outfit.filter(isLarge);
  const found: Found = [];
  const levels = clothes.map((i) => i.tags.formality);
  const [lo, hi] = [Math.min(...levels, target?.min ?? 5), Math.max(...levels, target?.max ?? 1)];
  // Compared with the occasion, not just the clothes: casual boots under a casual-ish shirt still fail a bank interview.
  if (target && shoes.tags.formality < target.min)
    found.push(note(`${itemName(shoes.tags)} (formality ${shoes.tags.formality}) are below the occasion (${target.min}+). Keep them if nothing better is available, but put dressier shoes in "missing" so the user knows.`));
  else if (clothes.length && (shoes.tags.formality < lo - 1 || shoes.tags.formality > hi + 1))
    found.push(note(`${itemName(shoes.tags)} (formality ${shoes.tags.formality}) are off the outfit's level. A short note, not a reason to drop it.`));

  const loose = clothes.filter((i) => LOOSE.has(i.fitOnMe) || i.tags.visual_weight === "heavy").length;
  if (shoes.tags.visual_weight === "light" && loose >= 2) found.push(note("Sleek shoes under a bulky outfit can look small. Mention it if it matters."));
  if (shoes.tags.visual_weight === "heavy" && loose === 0) found.push(note("Chunky shoes with a slim outfit: intentional in streetwear, odd in tailoring."));
  return found;
}
