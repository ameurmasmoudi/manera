import type { Item, Reference, SuggestedOutfit, Wear } from "@/lib/store/types";
import type { TaggedItem } from "@/lib/tag-schema";

export function tags(overrides: Partial<TaggedItem> = {}): TaggedItem {
  return {
    category: "top",
    subcategory: "tee",
    cut: "regular",
    fit_on_me_guess: "regular",
    length: "hip",
    formality: 2,
    warmth: 2,
    colors: [{ name: "white", hex: "#f5f5f5", role: "primary" }],
    pattern: "none",
    pattern_scale: "none",
    pattern_intensity: "none",
    texture: "smooth",
    finish: "matte",
    material: "cotton",
    visual_weight: "light",
    seasons: ["spring", "summer", "fall"],
    rain_ok: true,
    attributes: {},
    style_tags: ["minimal"],
    description: "Plain white cotton tee.",
    uncertain_fields: [],
    ...overrides,
  };
}

let n = 0;
export function item(overrides: Omit<Partial<Item>, "tags"> & { tags?: Partial<TaggedItem> } = {}): Item {
  n++;
  const { tags: t, ...rest } = overrides;
  return {
    id: `item-${n}`,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    imageId: `img-${n}.png`,
    status: "available",
    fitOnMe: "regular",
    embedding: null,
    ...rest,
    tags: tags(t),
  };
}

export function reference(overrides: Partial<Reference> = {}): Reference {
  n++;
  return {
    id: `ref-${n}`,
    createdAt: "2026-11-01T00:00:00.000Z",
    imageId: `shot-${n}.jpg`,
    screenshotId: `shot-${n}`,
    who: "only person",
    annotation: "Wide grey trousers, cream knit, brown loafers.",
    pieces: [{ category: "bottom", description: "wide grey trousers" }],
    keyPieces: ["wide trousers", "cream knit"],
    formality: 3,
    seasons: ["fall", "winter"],
    vibe: ["minimal"],
    colors: ["grey", "cream"],
    embedding: null,
    ...overrides,
  };
}

export function outfit(overrides: Partial<SuggestedOutfit> = {}): SuggestedOutfit {
  n++;
  return {
    id: `outfit-${n}`,
    createdAt: "2026-11-20T00:00:00.000Z",
    request: "office",
    title: `Outfit ${n}`,
    itemIds: [],
    method: { color: "tonal", silhouette: "loose top + slim bottom" },
    reasoning: "Works.",
    missing: null,
    workaround: null,
    stretch: false,
    replaces: null,
    feedback: null,
    ...overrides,
  };
}

export function wear(overrides: Partial<Wear> = {}): Wear {
  n++;
  return { id: `wear-${n}`, createdAt: "2026-11-27T08:00:00.000Z", wornOn: "2026-11-27", outfitId: null, itemIds: [], ...overrides };
}
