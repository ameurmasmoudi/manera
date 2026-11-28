import { z } from "zod";

/**
 * Tag schema for one wardrobe item.
 *
 * Split by who reads each field (see docs/agent-design.md, "Tag storage"):
 *   FIXED    → enums / numbers that code filters and checks. The model must pick from the list.
 *   FLEXIBLE → per-category details (collar, rise, sole...). Stored as JSONB later.
 *   FREE     → text for the LLM and for embeddings.
 *
 * The same schema is sent to Gemini as a structured-output schema, so the model
 * cannot invent values like "kinda loose" for an enum field.
 */

// Fixed color vocabulary: "navy" vs "dark blue" vs "midnight" would break filters.
export const COLOR_NAMES = [
  "black", "charcoal", "grey", "light grey", "white", "off-white", "cream", "beige",
  "khaki", "tan", "camel", "brown", "dark brown",
  "navy", "blue", "light blue", "denim blue", "teal",
  "olive", "dark green", "green", "sage", "mint",
  "burgundy", "red", "rust", "orange", "mustard", "yellow",
  "pink", "lavender", "purple",
] as const;

export const NEUTRAL_COLORS: readonly string[] = [
  "black", "charcoal", "grey", "light grey", "white", "off-white", "cream", "beige",
  "khaki", "tan", "camel", "brown", "dark brown", "navy", "denim blue", "olive",
];

export const CATEGORIES = ["top", "bottom", "outerwear", "shoes", "accessory", "full_body"] as const;
export const CUTS = [
  "slim", "regular", "straight", "relaxed", "boxy", "oversized",
  "tapered", "wide", "cropped", "flared",
] as const;
export const FIT_ON_ME = ["tight", "regular", "relaxed", "oversized"] as const;
export const LENGTHS = ["cropped", "hip", "long", "shorts", "ankle", "full", "not_applicable"] as const;
export const PATTERNS = [
  "none", "stripe", "check", "plaid", "houndstooth", "herringbone",
  "floral", "dots", "camo", "graphic", "other",
] as const;
export const PATTERN_SCALES = ["none", "small", "medium", "large"] as const;
export const PATTERN_INTENSITIES = ["none", "quiet", "bold"] as const;
export const TEXTURES = ["smooth", "textured", "rough"] as const;
export const FINISHES = ["matte", "shiny"] as const;
export const MATERIALS = [
  "cotton", "wool", "cashmere", "linen", "denim", "corduroy", "fleece", "knit",
  "leather", "suede", "canvas", "silk", "synthetic", "mesh", "rubber", "other",
] as const;
export const VISUAL_WEIGHTS = ["light", "medium", "heavy"] as const;
export const SEASONS = ["spring", "summer", "fall", "winter"] as const;

export const itemTagsSchema = z.object({
  // ---------- FIXED ----------
  category: z.enum(CATEGORIES),
  subcategory: z
    .string()
    .describe("Short garment type, lowercase: tee, shirt, overshirt, knit, hoodie, chinos, jeans, sneakers, boots, cap..."),
  cut: z.enum(CUTS).describe("The garment's own shape, judged from the photo."),
  fit_on_me_guess: z
    .enum(FIT_ON_ME)
    .describe("Best guess of how it fits the wearer. The user confirms this, so a guess is fine."),
  length: z.enum(LENGTHS),
  formality: z
    .number()
    .int()
    .min(1)
    .max(5)
    .describe("1 gym/lounge, 2 casual, 3 smart casual, 4 business/cocktail, 5 formal/black tie"),
  warmth: z.number().int().min(1).max(5).describe("1 very light (summer) to 5 very warm (heavy winter)"),
  colors: z
    .array(
      z.object({
        name: z.enum(COLOR_NAMES),
        hex: z.string().describe("Hex color of the fabric itself, e.g. #2f3e55. Ignore shadows and highlights."),
        role: z.enum(["primary", "secondary", "accent"]),
      }),
    )
    .min(1)
    .max(4)
    .describe("Primary color first."),
  pattern: z.enum(PATTERNS),
  pattern_scale: z.enum(PATTERN_SCALES).describe("'none' when pattern is 'none'."),
  pattern_intensity: z.enum(PATTERN_INTENSITIES).describe("'none' when pattern is 'none'."),
  texture: z.enum(TEXTURES),
  finish: z.enum(FINISHES),
  material: z.enum(MATERIALS).describe("Main material, best visual guess."),
  visual_weight: z.enum(VISUAL_WEIGHTS),
  seasons: z.array(z.enum(SEASONS)).min(1),
  rain_ok: z.boolean().describe("False for suede, canvas, delicate fabrics."),

  // ---------- FLEXIBLE ----------
  // Gemini's structured output handles fixed keys best, so free-form key/value
  // pairs are sent as a list and turned into an object afterwards.
  attributes: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .max(8)
    .describe(
      "Category-specific details. Tops: collar, closure, pockets, sleeve. Bottoms: rise, leg_opening, pleats. Shoes: sole, toe_shape, closure. Only what is clearly visible.",
    ),

  // ---------- FREE ----------
  style_tags: z
    .array(z.string())
    .max(5)
    .describe("Lowercase style words, e.g. minimal, workwear, streetwear, preppy, sporty, vintage, outdoor."),
  description: z
    .string()
    .describe("One or two sentences a stylist would write: shape, fabric, color nuance, character. No brand guesses."),

  // ---------- UI help ----------
  uncertain_fields: z
    .array(z.string())
    .describe("Names of fields you are unsure about, so the user checks them first. Empty if confident."),
});

export type ItemTags = z.infer<typeof itemTagsSchema>;

/** What the app works with after code normalizes the model output. */
export type TaggedItem = Omit<ItemTags, "attributes"> & {
  attributes: Record<string, string>;
};

/** Validates tags coming back from the browser (after the user edited them). */
export const storedTagsSchema = itemTagsSchema.extend({
  attributes: z.record(z.string(), z.string()),
});
