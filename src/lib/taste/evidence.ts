import type { Item, Profile, Reference, SuggestedOutfit, TasteVersion, Wear } from "@/lib/store/types";
import { itemName } from "@/lib/items";
import { colorKind } from "@/lib/stylist/evaluate";

/**
 * The CODE half of the taste profile (build step 8).
 * Code gathers and counts the signals; the model only writes the description.
 * Models are bad at counting across dozens of records, so they get the numbers ready-made
 * and can't invent a trend that isn't there.
 */

/** First profile after a few signals (a rough start beats nothing), then every 10. */
export const FIRST_UPDATE_AT = 3;
export const UPDATE_EVERY = 10;

export function shouldUpdate(pendingSignals: number, hasAiVersion: boolean): boolean {
  return pendingSignals >= (hasAiVersion ? UPDATE_EVERY : FIRST_UPDATE_AT);
}

/** ["a","b","a"] → "a ×2, b ×1" (top n). */
export function tally(values: string[], top = 6): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, top).map(([v, n]) => `${v} ×${n}`).join(", ");
}

const SILHOUETTES = ["loose top + slim bottom", "fitted top + wide bottom", "relaxed all over", "long layer over column", "straight and regular"];
function silhouetteKind(method: string): string {
  const m = method.toLowerCase();
  if (m.includes("straight") || m.includes("regular") || m.includes("clean")) return SILHOUETTES[4];
  if (m.includes("long") || m.includes("column")) return SILHOUETTES[3];
  if (m.includes("relaxed")) return SILHOUETTES[2];
  if (m.includes("fitted") || m.includes("wide")) return SILHOUETTES[1];
  if (m.includes("loose") || m.includes("slim")) return SILHOUETTES[0];
  return m;
}

/** "tonal: 5 good, 1 bad · complementary: 0 good, 3 bad" */
function methodScores(rated: SuggestedOutfit[], kind: (o: SuggestedOutfit) => string): string {
  const scores = new Map<string, { good: number; bad: number; nuance: number }>();
  for (const o of rated) {
    const k = kind(o);
    const s = scores.get(k) ?? { good: 0, bad: 0, nuance: 0 };
    s[o.feedback!.rating]++;
    scores.set(k, s);
  }
  return [...scores]
    .sort((a, b) => b[1].good + b[1].bad + b[1].nuance - (a[1].good + a[1].bad + a[1].nuance))
    .map(([k, s]) => `${k}: ${s.good} good, ${s.bad} bad, ${s.nuance} nuance`)
    .join(" · ");
}

export type EvidenceInput = {
  profile: Profile;
  items: Item[];
  /** Newest first. Only rated ones are used. */
  outfits: SuggestedOutfit[];
  wears: Wear[];
  references: Reference[];
  /** Signals after this moment are "new" (what current mood should follow). null = everything is new. */
  since: string | null;
};

export function buildEvidence(input: EvidenceInput): string {
  const { profile, items, outfits, wears, references, since } = input;
  const byId = new Map(items.map((i) => [i.id, i]));
  const name = (id: string) => (byId.has(id) ? itemName(byId.get(id)!.tags) : "deleted item");
  const isNew = (t: string) => !since || t > since;

  const rated = outfits.filter((o) => o.feedback);
  const by = (r: string) => rated.filter((o) => o.feedback!.rating === r);
  const colorsOf = (list: SuggestedOutfit[]) =>
    list.flatMap((o) => o.itemIds.flatMap((id) => byId.get(id)?.tags.colors.filter((c) => c.role === "primary").map((c) => c.name) ?? []));
  const itemsOf = (list: SuggestedOutfit[]) => list.flatMap((o) => o.itemIds.filter((id) => byId.has(id)).map(name));
  const tagsOf = (list: SuggestedOutfit[]) => list.flatMap((o) => o.itemIds.flatMap((id) => byId.get(id)?.tags.style_tags ?? []));
  const notes = rated.filter((o) => o.feedback!.note).slice(0, 15)
    .map((o) => `- (${o.feedback!.rating}) "${o.feedback!.note}" on ${o.title}`);

  const sections: string[] = [];
  sections.push(`# The user's own words
Style line: ${profile.styleLine || "not written"}
Body and fit notes: ${profile.bodyNotes || "none"}`);

  if (rated.length) {
    const [good, bad, nuance] = [by("good"), by("bad"), by("nuance")];
    const line = (label: string, value: string) => (value ? `${label}: ${value}` : "");
    sections.push([
      `# Ratings, all time: ${good.length} good, ${bad.length} bad, ${nuance.length} nuance`,
      line("Chips (what was off)", tally(rated.flatMap((o) => o.feedback!.chips), 9)),
      line("Color methods", methodScores(rated, (o) => colorKind(o.method.color).replace("_", " + "))),
      line("Silhouettes", methodScores(rated, (o) => silhouetteKind(o.method.silhouette))),
      line("Colors in good outfits", tally(colorsOf(good))),
      line("Colors in bad outfits", tally(colorsOf(bad))),
      line("Style tags in good outfits", tally(tagsOf(good))),
      line("Style tags in bad outfits", tally(tagsOf(bad))),
      line("Items most in good outfits", tally(itemsOf(good), 5)),
      line("Items most in bad outfits", tally(itemsOf(bad), 5)),
      notes.length ? `Their notes, newest first:\n${notes.join("\n")}` : "",
    ].filter(Boolean).join("\n"));
  } else {
    sections.push("# Ratings\nNone yet.");
  }

  if (wears.length) {
    sections.push(`# Logged wears (${wears.length}, logging is optional so this is incomplete)
Most worn: ${tally(wears.flatMap((w) => w.itemIds.map(name)), 8)}`);
  }

  if (references.length) {
    sections.push(`# Saved inspo (${references.length} outfits they screenshotted because they liked them)
Vibes: ${tally(references.flatMap((r) => r.vibe), 8)}
Key pieces: ${tally(references.flatMap((r) => r.keyPieces), 8)}
Colors: ${tally(references.flatMap((r) => r.colors), 8)}
Average formality: ${(references.reduce((s, r) => s + r.formality, 0) / references.length).toFixed(1)} (1 gym, 2 casual, 3 smart casual, 4 business, 5 formal)`);
  }

  const fresh = [
    ...rated.filter((o) => isNew(o.feedback!.at)).map((o) => {
      const f = o.feedback!;
      const details = [f.chips.join(", "), f.note && `"${f.note}"`].filter(Boolean).join(" · ");
      return `- RATED ${f.rating.toUpperCase()}: ${o.title} (${o.method.color}; ${o.method.silhouette}): ${o.itemIds.map(name).join(", ")}${details ? ` → ${details}` : ""}`;
    }),
    ...wears.filter((w) => isNew(w.createdAt)).map((w) => `- WORE (${w.wornOn}): ${w.itemIds.map(name).join(", ")}`),
    ...references.filter((r) => isNew(r.createdAt)).map((r) => `- SAVED INSPO: ${r.annotation} (vibe: ${r.vibe.join(", ")})`),
  ];
  sections.push(`# New since the last update (${fresh.length}): current mood should follow these
${fresh.length ? fresh.join("\n") : "nothing new"}`);

  return sections.join("\n\n");
}

/** How the current profile is shown to the model that updates it. */
export function describeVersion(v: TasteVersion | undefined): string {
  if (!v) return "No profile yet: this is the first one.";
  return `Core: ${v.core || "(empty)"}\nCurrent mood: ${v.mood || "(empty)"}\nAvoid: ${v.avoid || "(empty)"}`;
}
