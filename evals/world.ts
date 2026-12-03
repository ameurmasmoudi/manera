import { createHash } from "node:crypto";
import type { Item, Profile, Reference, SuggestedOutfit, TasteVersion, Wear } from "@/lib/store/types";
import type { TaggedItem } from "@/lib/tag-schema";
import { tags } from "@/lib/test/fixtures";

/**
 * The fixed fake world every eval case starts from: one realistic wardrobe, inspo, a wear log,
 * past ratings and a taste profile. Cases tweak a copy (an item in the laundry, no formal shoes...).
 *
 * Ids look like real ones (uuids) so the agent sees what it sees in production,
 * but they're derived from a stable key, so cases and reports can refer to "green-overshirt".
 */

export const id = (key: string) => {
  const h = createHash("sha1").update(`manera-eval:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

type Color = TaggedItem["colors"][number]["name"];
type Def = [key: string, fit: Item["fitOnMe"], t: Partial<TaggedItem> & { color: [Color, string] }];

const COLD = ["fall", "winter"] as const;
const MILD = ["spring", "fall", "winter"] as const;
const ALL = ["spring", "summer", "fall", "winter"] as const;

const WARDROBE: Def[] = [
  // tops
  ["white-oxford", "regular", { subcategory: "oxford shirt", color: ["white", "#f4f4f2"], formality: 3, warmth: 2, seasons: [...ALL], description: "White cotton oxford shirt, button-down collar." }],
  ["blue-oxford", "regular", { subcategory: "oxford shirt", color: ["light blue", "#a9c4e0"], formality: 3, warmth: 2, seasons: [...ALL], description: "Light blue oxford shirt." }],
  ["navy-knit", "regular", { subcategory: "merino knit", color: ["navy", "#1d2840"], formality: 3, warmth: 3, texture: "textured", material: "wool", seasons: [...MILD], description: "Navy fine merino crewneck." }],
  ["cream-cable", "relaxed", { subcategory: "cable knit", color: ["cream", "#eee4cf"], formality: 2, warmth: 4, texture: "rough", material: "wool", seasons: [...COLD], visual_weight: "heavy", description: "Chunky cream cable-knit sweater." }],
  ["white-tee", "relaxed", { subcategory: "tee", color: ["white", "#f5f5f5"], formality: 2, warmth: 1, seasons: [...ALL], description: "Heavyweight white tee." }],
  ["black-tee", "regular", { subcategory: "tee", color: ["black", "#141414"], formality: 2, warmth: 1, seasons: [...ALL], description: "Plain black tee." }],
  ["grey-hoodie", "oversized", { subcategory: "hoodie", color: ["grey", "#8a8a8a"], formality: 1, warmth: 3, texture: "textured", material: "fleece", seasons: [...MILD], style_tags: ["sporty"], description: "Grey marl hoodie." }],
  ["breton", "regular", { subcategory: "breton top", color: ["off-white", "#f1ede4"], formality: 2, warmth: 2, pattern: "stripe", pattern_scale: "medium", pattern_intensity: "bold", seasons: [...ALL], description: "Off-white and navy striped breton top." }],
  ["red-sweater", "regular", { subcategory: "crewneck sweater", color: ["red", "#b3242c"], formality: 2, warmth: 3, texture: "textured", material: "wool", seasons: [...COLD], description: "Bright red wool crewneck." }],
  ["white-linen", "relaxed", { subcategory: "linen shirt", color: ["white", "#f6f4ee"], formality: 3, warmth: 1, texture: "textured", material: "linen", seasons: ["spring", "summer"], description: "White linen shirt." }],
  // bottoms
  ["black-jeans", "regular", { category: "bottom", subcategory: "jeans", color: ["black", "#1b1b1d"], formality: 2, warmth: 2, length: "full", texture: "textured", material: "denim", seasons: [...ALL], description: "Black straight jeans." }],
  ["blue-jeans", "regular", { category: "bottom", subcategory: "jeans", color: ["denim blue", "#3b5a7a"], formality: 2, warmth: 2, length: "full", texture: "textured", material: "denim", seasons: [...ALL], description: "Mid-blue straight jeans." }],
  ["beige-chinos", "regular", { category: "bottom", subcategory: "chinos", color: ["beige", "#c8b48f"], formality: 3, warmth: 2, length: "full", seasons: [...ALL], description: "Beige straight chinos." }],
  ["charcoal-trousers", "regular", { category: "bottom", subcategory: "wool trousers", color: ["charcoal", "#36383b"], formality: 4, warmth: 3, length: "full", material: "wool", seasons: [...MILD], description: "Charcoal tailored wool trousers." }],
  ["black-wide", "relaxed", { category: "bottom", subcategory: "wide trousers", color: ["black", "#151515"], formality: 3, warmth: 3, length: "full", material: "wool", seasons: [...MILD], description: "Black wide-leg trousers." }],
  ["grey-sweatpants", "relaxed", { category: "bottom", subcategory: "sweatpants", color: ["grey", "#8d8d8d"], formality: 1, warmth: 3, length: "full", texture: "textured", material: "fleece", seasons: [...MILD], style_tags: ["sporty"], description: "Grey fleece sweatpants." }],
  ["navy-shorts", "regular", { category: "bottom", subcategory: "shorts", color: ["navy", "#22304d"], formality: 2, warmth: 1, length: "shorts", seasons: ["summer"], description: "Navy cotton shorts." }],
  // outerwear
  ["green-overshirt", "relaxed", { category: "outerwear", subcategory: "overshirt", color: ["dark green", "#2f4a34"], formality: 3, warmth: 3, texture: "textured", material: "cotton", seasons: [...MILD], description: "Dark green cotton twill overshirt." }],
  ["charcoal-coat", "regular", { category: "outerwear", subcategory: "wool overcoat", color: ["charcoal", "#333333"], formality: 4, warmth: 5, length: "long", texture: "textured", material: "wool", seasons: [...COLD], description: "Charcoal knee-length wool overcoat." }],
  ["denim-jacket", "regular", { category: "outerwear", subcategory: "denim jacket", color: ["denim blue", "#4a6a8c"], formality: 2, warmth: 2, texture: "textured", material: "denim", seasons: ["spring", "fall"], description: "Mid-wash denim jacket." }],
  ["navy-blazer", "regular", { category: "outerwear", subcategory: "blazer", color: ["navy", "#1f2a44"], formality: 4, warmth: 2, seasons: [...ALL], description: "Unstructured navy wool blazer." }],
  // shoes
  ["white-sneakers", "regular", { category: "shoes", subcategory: "leather sneakers", color: ["white", "#f0f0f0"], formality: 2, warmth: 2, seasons: [...ALL], description: "White leather sneakers." }],
  ["brown-chelsea", "regular", { category: "shoes", subcategory: "chelsea boots", color: ["brown", "#6b4a2f"], formality: 3, warmth: 3, material: "suede", rain_ok: false, seasons: [...MILD], description: "Brown suede chelsea boots." }],
  ["black-derby", "regular", { category: "shoes", subcategory: "derby shoes", color: ["black", "#161616"], formality: 4, warmth: 2, material: "leather", finish: "shiny", visual_weight: "light", seasons: [...ALL], description: "Black polished leather derbies." }],
  ["running-shoes", "regular", { category: "shoes", subcategory: "running shoes", color: ["grey", "#9a9a9a"], formality: 1, warmth: 1, material: "mesh", seasons: [...ALL], style_tags: ["sporty"], description: "Grey running shoes." }],
];

const REFERENCES: Omit<Reference, "id" | "createdAt" | "imageId" | "screenshotId" | "who" | "pieces" | "embedding">[] = [
  { annotation: "Cream cable knit, wide brown corduroy trousers and suede boots: tonal earth tones, relaxed and textured.", keyPieces: ["cable knit", "wide cords", "suede boots"], vibe: ["workwear", "relaxed"], formality: 2, seasons: ["fall", "winter"], colors: ["cream", "brown"] },
  { annotation: "Long camel coat over an all-black slim column: black turtleneck, black trousers, black boots.", keyPieces: ["camel coat", "black turtleneck"], vibe: ["minimal"], formality: 4, seasons: ["fall", "winter"], colors: ["camel", "black"] },
  { annotation: "Oversized striped shirt tucked into pleated grey trousers, white sneakers: easy smart casual.", keyPieces: ["striped shirt", "pleated trousers"], vibe: ["relaxed", "minimal"], formality: 3, seasons: ["spring", "summer", "fall"], colors: ["white", "grey"] },
  { annotation: "Navy knit layered over a white shirt collar, beige chinos, brown loafers: quiet preppy.", keyPieces: ["navy knit", "white collar", "chinos"], vibe: ["preppy", "minimal"], formality: 3, seasons: ["fall", "winter", "spring"], colors: ["navy", "white", "beige"] },
  { annotation: "Olive overshirt open over a white tee, black wide trousers, chunky boots: relaxed workwear.", keyPieces: ["overshirt", "wide trousers"], vibe: ["workwear"], formality: 2, seasons: ["fall", "spring"], colors: ["olive", "white", "black"] },
];

export type World = {
  items: Item[];
  references: Reference[];
  outfits: SuggestedOutfit[];
  wears: Wear[];
  taste: TasteVersion[];
  profile: Profile;
};

/** A fresh copy of the base world, as of `today` (YYYY-MM-DD). */
export function baseWorld(today: string): World {
  const at = (daysAgo: number) => new Date(Date.parse(`${today}T09:00:00Z`) - daysAgo * 86_400_000).toISOString();
  const items: Item[] = WARDROBE.map(([key, fit, { color, ...t }]) => ({
    id: id(key), createdAt: at(60), updatedAt: at(60), imageId: `${id(key)}.png`, status: "available", fitOnMe: fit, embedding: null,
    tags: tags({ fit_on_me_guess: fit, colors: [{ name: color[0], hex: color[1], role: "primary" }], style_tags: ["minimal"], ...t }),
  }));
  // One nickname, like a user would set: "my wedding blazer" must find the navy blazer.
  items.find((i) => i.id === id("navy-blazer"))!.nickname = "wedding blazer";
  const references: Reference[] = REFERENCES.map((r, n) => ({
    ...r, id: id(`ref-${n}`), createdAt: at(30 - n), imageId: `${id(`ref-${n}`)}.jpg`, screenshotId: `shot-${n}`, who: "only person", pieces: [], embedding: null,
  }));
  const past = (key: string, title: string, ids: string[], color: string, sil: string, daysAgo: number, feedback: SuggestedOutfit["feedback"]): SuggestedOutfit => ({
    id: id(key), createdAt: at(daysAgo), request: "past", title, itemIds: ids.map(id), method: { color, silhouette: sil },
    reasoning: "", missing: null, workaround: null, stretch: false, replaces: null, feedback,
  });
  const outfits: SuggestedOutfit[] = [
    past("past-1", "Navy knit, wide trousers", ["navy-knit", "black-wide", "white-sneakers"], "all neutrals", "fitted top + wide bottom", 6,
      { rating: "good", chips: [], note: "this is exactly me", at: at(5) }),
    past("past-2", "Red pop", ["red-sweater", "blue-jeans", "white-sneakers"], "neutral + accent", "straight and regular", 9,
      { rating: "bad", chips: ["too much", "not me"], note: "too loud", at: at(8) }),
    past("past-3", "Breton and chinos", ["breton", "beige-chinos", "white-sneakers"], "neutral + accent", "straight and regular", 12,
      { rating: "nuance", chips: ["too boring"], note: "", at: at(11) }),
  ];
  const wears: Wear[] = [
    // Yesterday: the exact combination must not come back today.
    { id: id("wear-1"), createdAt: at(1), wornOn: at(1).slice(0, 10), outfitId: null, itemIds: ["cream-cable", "black-jeans", "brown-chelsea"].map(id) },
    { id: id("wear-2"), createdAt: at(6), wornOn: at(6).slice(0, 10), outfitId: id("past-1"), itemIds: ["navy-knit", "black-wide", "white-sneakers"].map(id) },
  ];
  const taste: TasteVersion[] = [{
    id: id("taste-1"), createdAt: at(4), source: "ai", summary: "",
    core: "Clean, relaxed neutrals: navy, cream, grey, white, black. One textured piece per outfit. Straight or wide trousers.",
    mood: "Knits and wide trousers lately.",
    avoid: "Loud colors and busy patterns; sporty pieces outside the gym.",
  }];
  const profile: Profile = { styleLine: "clean and relaxed, mostly neutrals", bodyNotes: "", location: null, coldOffset: 0 };
  return { items, references, outfits, wears, taste, profile };
}

export const WORLD_KEYS = WARDROBE.map(([key]) => key);
