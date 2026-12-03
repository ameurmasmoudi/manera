import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateOutfit, type EvaluateInput } from "./evaluate";
import { item, outfit, wear } from "@/lib/test/fixtures";
import type { Item } from "@/lib/store/types";
import type { COLOR_NAMES } from "@/lib/tag-schema";

const color = (name: (typeof COLOR_NAMES)[number], hex: string) => [{ name, hex, role: "primary" as const }];

// A small wardrobe with known colors and fits.
const cream = item({ id: "cream", fitOnMe: "relaxed", tags: { subcategory: "knit", colors: color("cream", "#efe6d2"), texture: "textured", material: "knit", formality: 3, warmth: 3 } });
const camel = item({ id: "camel", fitOnMe: "regular", tags: { category: "bottom", subcategory: "trousers", colors: color("camel", "#b5885a"), formality: 3, warmth: 3 } });
const brownBoots = item({ id: "boots", tags: { category: "shoes", subcategory: "boots", colors: color("brown", "#6b4a2f"), formality: 3, visual_weight: "medium", rain_ok: false, material: "suede" } });
const tealTee = item({ id: "teal", fitOnMe: "regular", tags: { subcategory: "tee", colors: color("teal", "#1f7a7a"), formality: 2 } });
const rustShirt = item({ id: "rust", fitOnMe: "relaxed", tags: { subcategory: "shirt", colors: color("rust", "#b5532a"), formality: 3 } });
const greyTee = item({ id: "grey", fitOnMe: "regular", tags: { subcategory: "tee", colors: color("grey", "#8a8a8a"), formality: 2 } });
const jeans = item({ id: "jeans", fitOnMe: "regular", tags: { category: "bottom", subcategory: "jeans", colors: color("denim blue", "#3b5a7a"), formality: 2, texture: "textured", material: "denim" } });
const wide = item({ id: "wide", fitOnMe: "relaxed", tags: { category: "bottom", subcategory: "wide trousers", colors: color("black", "#151515"), formality: 3 } });
const blazer = item({ id: "blazer", fitOnMe: "regular", tags: { category: "outerwear", subcategory: "blazer", colors: color("navy", "#1d2840"), formality: 5, warmth: 3 } });
const coat = item({ id: "coat", fitOnMe: "regular", tags: { category: "outerwear", subcategory: "coat", colors: color("charcoal", "#333333"), formality: 3, warmth: 5, length: "long", texture: "textured" } });
const sneakers = item({ id: "sneakers", tags: { category: "shoes", subcategory: "sneakers", colors: color("white", "#f5f5f5"), formality: 2, visual_weight: "medium" } });
const wardrobe: Item[] = [cream, camel, brownBoots, tealTee, rustShirt, greyTee, jeans, wide, blazer, coat, sneakers];

const base = (over: Partial<EvaluateInput>): EvaluateInput => ({
  itemIds: [], items: wardrobe, colorMethod: "tonal", silhouetteMethod: "loose top + slim bottom",
  weather: null, wears: [], outfits: [], today: "2026-11-29", ...over,
});
const messages = (e: ReturnType<typeof evaluateOutfit>, check?: string) =>
  e.issues.filter((i) => !check || i.check === check).map((i) => `${i.severity}: ${i.message}`).join("\n");

test("a good tonal outfit passes the main checks", () => {
  const e = evaluateOutfit(base({ itemIds: ["cream", "camel", "boots"] }));
  assert.equal(e.verdict, "ok", messages(e));
  assert.ok(e.passed.includes("color") && e.passed.includes("silhouette") && e.passed.includes("repeat"));
});

test("validation errors come back as 'fix' and stop the other checks", () => {
  const e = evaluateOutfit(base({ itemIds: ["cream", "ghost"] }));
  assert.equal(e.verdict, "fix");
  assert.equal(e.issues[0].check, "items");
});

test("a wrong color claim is caught with the reason", () => {
  const e = evaluateOutfit(base({ itemIds: ["teal", "camel", "boots"], colorMethod: "tonal" }));
  assert.match(messages(e, "color"), /Claimed tonal, but .* apart/);
  const comp = evaluateOutfit(base({ itemIds: ["teal", "jeans"], colorMethod: "complementary" }));
  assert.match(messages(comp, "color"), /no opposite colors/);
  const ok = evaluateOutfit(base({ itemIds: ["rust", "camel"], colorMethod: "neutral + accent" }));
  assert.doesNotMatch(messages(ok, "color"), /warn/);
});

test("teal and rust are complementary", () => {
  const swap = item({ id: "teal-bottom", fitOnMe: "regular", tags: { category: "bottom", subcategory: "chinos", colors: color("teal", "#1f7a7a"), formality: 3 } });
  const e = evaluateOutfit(base({ items: [...wardrobe, swap], itemIds: ["rust", "teal-bottom"], colorMethod: "complementary" }));
  assert.equal(messages(e, "color"), "");
});

test("formality: 2-level gap asks for a label, 3 is too wide, occasion range is checked", () => {
  assert.match(messages(evaluateOutfit(base({ itemIds: ["blazer", "grey", "jeans"] })), "formality"), /too wide/);
  assert.match(messages(evaluateOutfit(base({ itemIds: ["cream", "jeans"], formality: { min: 4, max: 5 } })), "formality"), /Outside the occasion's formality 4-5/);
});

test("silhouette uses how items fit the user, not their cut", () => {
  const e = evaluateOutfit(base({ itemIds: ["grey", "jeans"], silhouetteMethod: "loose top + slim bottom" }));
  assert.match(messages(e, "silhouette"), /top fits regular/);
  const sloppy = evaluateOutfit(base({ itemIds: ["rust", "wide", "sneakers"], silhouetteMethod: "relaxed all over" }));
  assert.match(messages(sloppy, "silhouette"), /no structure/);
});

test("all-smooth tonal outfits are told to add texture", () => {
  const smoothTop = item({ id: "smooth-cream", fitOnMe: "relaxed", tags: { colors: color("cream", "#efe6d2"), texture: "smooth" } });
  const e = evaluateOutfit(base({ items: [...wardrobe, smoothTop], itemIds: ["smooth-cream", "camel"] }));
  assert.match(messages(e, "texture"), /looks flat/);
});

test("weather: too light in the cold, no coat, rain; shoes only get notes", () => {
  const cold = { summary: "rain", nowC: 4, minC: 2, maxC: 7, rainChance: 80 };
  const e = evaluateOutfit(base({ itemIds: ["cream", "camel", "boots"], weather: cold }));
  const text = messages(e, "weather");
  assert.match(text, /fix: Too light for ~4°C/);
  assert.match(text, /fix: No outerwear at ~4°C\. Add one: .*charcoal coat/);
  assert.match(text, /note: brown boots won't love the rain/);
  assert.equal(evaluateOutfit(base({ itemIds: ["cream", "coat", "camel", "boots"], weather: { ...cold, rainChance: 0, summary: "clear" } })).issues.filter((i) => i.check === "weather").length, 0);
});

test("weather: way too warm or too cold is a hard error, and the cold setting shifts it", () => {
  // Tunis on the day this was reported: 11°C now, 10 to 17°C. The user runs a bit warm (+3).
  const mild = { summary: "partly cloudy", nowC: 11, minC: 10, maxC: 17, rainChance: 5 };
  const lined = item({ id: "lined", tags: { category: "outerwear", subcategory: "bomber", colors: color("black", "#191919"), formality: 2, warmth: 3 } });
  const padded = item({ id: "padded", tags: { category: "outerwear", subcategory: "bomber", colors: color("black", "#111111"), formality: 2, warmth: 5 } });
  const hoodie = item({ id: "hoodie", tags: { subcategory: "hoodie", colors: color("charcoal", "#333333"), formality: 1, warmth: 4 } });
  const tee = item({ id: "tee", tags: { subcategory: "tee", colors: color("grey", "#8a8a8a"), formality: 2, warmth: 1 } });
  const items = [...wardrobe.filter((i) => i.tags.category !== "outerwear"), lined, padded, hoodie, tee];
  const check = (itemIds: string[], coldOffset = 3) =>
    messages(evaluateOutfit(base({ items, itemIds, weather: mild, coldOffset })), "weather");

  // The two options the user got: both are now rejected.
  assert.match(check(["hoodie", "padded", "jeans", "sneakers"]), /fix: Too warm for ~14°C for them/);
  assert.match(check(["cream", "jeans", "sneakers"]), /fix: No outerwear at ~11°C for them\. Add one: black bomber works today/);
  // What fits: the lined bomber over a tee or a knit.
  assert.equal(check(["tee", "lined", "jeans", "sneakers"]), "");
  assert.equal(check(["cream", "lined", "jeans", "sneakers"]), "");
  // Like most people, the padded bomber is fine at 11°C.
  assert.equal(check(["tee", "padded", "jeans", "sneakers"], 0), "");
  // No suitable jacket in the wardrobe: only a warning, the stylist says what's missing.
  const noJacket = messages(evaluateOutfit(base({ items: items.filter((i) => i.id !== "lined"), itemIds: ["cream", "jeans", "sneakers"], weather: mild, coldOffset: 3 })), "weather");
  assert.match(noJacket, /warn: No outerwear.*put it in "missing"/);
});

test("weather: gets cold easily brings the jacket in sooner", () => {
  const fresh = { summary: "clear", nowC: 14, minC: 12, maxC: 18, rainChance: 0 };
  const onFresh = (coldOffset: number) =>
    messages(evaluateOutfit(base({ itemIds: ["cream", "jeans", "sneakers"], weather: fresh, coldOffset })), "weather");
  assert.doesNotMatch(onFresh(0), /No outerwear/);
  assert.match(onFresh(-3), /No outerwear at ~11°C for them/);
});

test("repeats: exact outfit worn within 3 days must change, single pieces only warn", () => {
  const wears = [wear({ wornOn: "2026-11-27", itemIds: ["cream", "camel", "sneakers"] })];
  const same = evaluateOutfit(base({ itemIds: ["cream", "camel", "boots"], wears }));
  assert.equal(same.verdict, "fix");
  assert.match(messages(same, "repeat"), /exact combination on 2026-11-27/);
  const piece = evaluateOutfit(base({ itemIds: ["cream", "jeans"], colorMethod: "neutral + accent", wears }));
  assert.match(messages(piece, "repeat"), /warn: Worn in the last 3 days: cream knit/);
  const old = evaluateOutfit(base({ itemIds: ["cream", "camel"], wears: [wear({ wornOn: "2026-11-20", itemIds: ["cream", "camel"] })] }));
  assert.equal(messages(old, "repeat"), "");
});

test("past ratings: bad combos are flagged, favorites are allowed, edits don't flag themselves", () => {
  const at = "2026-11-25T00:00:00.000Z";
  const bad = outfit({ id: "o-bad", title: "Flat", itemIds: ["cream", "camel"], feedback: { rating: "bad", chips: ["too boring"], note: "", at } });
  assert.match(messages(evaluateOutfit(base({ itemIds: ["cream", "camel", "boots"], outfits: [bad] })), "repeat"), /rated this combination bad .*too boring/);
  const loved = outfit({ itemIds: ["cream", "camel"], feedback: { rating: "good", chips: [], note: "", at } });
  assert.match(messages(evaluateOutfit(base({ itemIds: ["cream", "camel"], outfits: [loved] })), "repeat"), /note: A favorite/);
  const draft = outfit({ id: "o-draft", itemIds: ["cream", "camel"] });
  assert.match(messages(evaluateOutfit(base({ itemIds: ["cream", "camel"], outfits: [draft] })), "repeat"), /Suggested recently/);
  assert.equal(messages(evaluateOutfit(base({ itemIds: ["cream", "camel"], outfits: [draft], replaces: "o-draft" })), "repeat"), "");
});

test("shoes never produce more than a note", () => {
  const e = evaluateOutfit(base({ itemIds: ["blazer", "cream", "camel", "sneakers"], formality: { min: 4, max: 5 } }));
  assert.ok(e.issues.filter((i) => i.check === "shoes").every((i) => i.severity === "note"));
  assert.match(messages(evaluateOutfit(base({ itemIds: ["cream", "camel"] })), "shoes"), /No shoes picked/);
});

test("a piece suggested again and again is flagged when alternatives exist", () => {
  const recent = [1, 2, 3].map(() => outfit({ itemIds: ["cream", "jeans"] }));
  const e = evaluateOutfit(base({ itemIds: ["grey", "jeans"], colorMethod: "neutral + accent", outfits: recent }));
  assert.match(messages(e, "repeat"), /blue jeans|denim blue jeans/);
  assert.match(messages(e, "repeat"), /3\+ of the last 10/);
});

test("an all-neutral outfit is a valid method, and mismatches name what the outfit really is", () => {
  const ok = evaluateOutfit(base({ itemIds: ["grey", "wide"], colorMethod: "all neutrals", silhouetteMethod: "fitted top + wide bottom" }));
  assert.equal(messages(ok, "color"), "");
  const wrong = evaluateOutfit(base({ itemIds: ["grey", "wide"], colorMethod: "neutral + accent", silhouetteMethod: "relaxed all over" }));
  // A wrong label on a clean outfit is only a note: propose_outfit relabels it, no re-check needed.
  assert.match(messages(wrong, "color"), /^note: .*no accent color\. Label only: it reads as all neutrals/);
  assert.match(messages(wrong, "silhouette"), /^note: .*it reads as fitted top \+ wide bottom/);
  assert.ok(!wrong.issues.some((i) => i.severity === "warn" && (i.check === "color" || i.check === "silhouette")));
  const comp = evaluateOutfit(base({ itemIds: ["teal", "camel"], colorMethod: "tonal" }));
  assert.match(messages(comp, "color"), /reads as /i);
});

test("regular top + regular bottom is a named silhouette", () => {
  assert.equal(messages(evaluateOutfit(base({ itemIds: ["grey", "jeans"], colorMethod: "neutral + accent", silhouetteMethod: "straight and regular" })), "silhouette"), "");
  assert.match(messages(evaluateOutfit(base({ itemIds: ["grey", "jeans"], silhouetteMethod: "relaxed all over" })), "silhouette"), /^note: .*it reads as straight and regular/);
});

test("the evaluation reports what the outfit really is", () => {
  const e = evaluateOutfit(base({ itemIds: ["grey", "wide"], colorMethod: "complementary", silhouetteMethod: "loose top + slim bottom" }));
  assert.deepEqual(e.detected, { color: "all neutrals", silhouette: "fitted top + wide bottom" });
});

test("shoes below the occasion get a note pointing to missing", () => {
  const boots = item({ id: "boots", tags: { category: "shoes", subcategory: "chelsea boots", formality: 3 } });
  const shirt = item({ id: "shirt", tags: { subcategory: "oxford shirt", formality: 3 } });
  const trousers = item({ id: "trousers", tags: { category: "bottom", subcategory: "wool trousers", formality: 4 } });
  const e = evaluateOutfit(base({ itemIds: ["shirt", "trousers", "boots"], items: [boots, shirt, trousers], formality: { min: 4, max: 5 } }));
  const shoes = e.issues.filter((i) => i.check === "shoes");
  assert.ok(shoes.every((i) => i.severity === "note"));
  assert.match(shoes.map((i) => i.message).join(" "), /below the occasion.*"missing"/);
});
