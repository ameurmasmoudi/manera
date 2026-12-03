import type { COLOR_NAMES, FIT_ON_ME, SEASONS, TaggedItem } from "@/lib/tag-schema";

/**
 * Data model. These types are the contract between the app and storage.
 * Today they are saved by the local JSON store; in step 1 a Neon store
 * (Postgres + pgvector + object storage) implements the same interface.
 */

export const ITEM_STATUSES = ["available", "laundry", "lent", "repair", "stored", "retired"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type Item = {
  id: string;
  createdAt: string;
  updatedAt: string;
  imageId: string;
  status: ItemStatus;
  fitOnMe: (typeof FIT_ON_ME)[number];
  tags: TaggedItem;
  /** The user's own name for it ("wedding blazer"), optional. Not an AI tag: only the user sets it. */
  nickname?: string | null;
  /** Shared embedding space with references (powers "similar to this item"). */
  embedding: number[] | null;
};

export type ReferencePiece = {
  category: string;
  description: string;
};

export type Reference = {
  id: string;
  createdAt: string;
  imageId: string;
  /** All outfits extracted from one screenshot share this id. */
  screenshotId: string;
  /** Which person/outfit in the screenshot, e.g. "person on the left". */
  who: string;
  annotation: string;
  pieces: ReferencePiece[];
  keyPieces: string[];
  formality: number;
  seasons: (typeof SEASONS)[number][];
  vibe: string[];
  colors: (typeof COLOR_NAMES)[number][];
  embedding: number[] | null;
};

/**
 * How the outfit was built. inspiredBy = the saved reference that shaped it, if any
 * (kept in the same jsonb column, so no migration; lets us measure how inspo-driven suggestions are).
 */
export type OutfitMethod = { color: string; silhouette: string; inspiredBy?: string | null };

/** Rating UI (docs/agent-design.md, section 7). Chips are structured so code can count them. */
export const RATINGS = ["good", "bad", "nuance"] as const;
export type Rating = (typeof RATINGS)[number];
export const FEEDBACK_CHIPS = [
  "too formal", "too casual", "too boring", "too much", "colors off",
  "wrong for weather", "fit looks off", "not me", "love one piece",
] as const;
export type FeedbackChip = (typeof FEEDBACK_CHIPS)[number];

export type OutfitFeedback = {
  rating: Rating;
  chips: FeedbackChip[];
  note: string;
  at: string;
};

/** Every outfit the stylist proposes is stored, even ones the user ignores (fights repetition later). */
export type SuggestedOutfit = {
  id: string;
  createdAt: string;
  request: string;
  title: string;
  itemIds: string[];
  method: OutfitMethod;
  reasoning: string;
  missing: string | null;
  workaround: string | null;
  stretch: boolean;
  replaces: string | null;
  /** null until the user rates it (in the card, or by telling the stylist). */
  feedback: OutfitFeedback | null;
};

/**
 * "I wore this" log. Incomplete by nature: not logged does NOT mean not worn.
 * outfitId is null when the user logs a combination the stylist didn't suggest.
 */
export type Wear = {
  id: string;
  createdAt: string;
  /** The user's local date, YYYY-MM-DD. */
  wornOn: string;
  outfitId: string | null;
  itemIds: string[];
};

export type Profile = {
  /** Cold start: one line the user writes, refined later by ratings and references. */
  styleLine: string;
  bodyNotes: string;
  /** Used for weather and hemisphere-aware seasons. Optional. */
  location: { label: string; lat: number; lon: number } | null;
  /**
   * How the user feels the cold, in °C added to the forecast before dressing them:
   * +4 = runs warm (10°C feels like 14°C to them), -3 = gets cold easily. 0 = like most people.
   */
  coldOffset: number;
};

export const EMPTY_PROFILE: Profile = { styleLine: "", bodyNotes: "", location: null, coldOffset: 0 };

/** The choices on the profile page, from chilly to warm-blooded. */
export const COLD_OFFSETS = [
  { value: -3, label: "I get cold easily" },
  { value: 0, label: "Normal" },
  { value: 3, label: "I run a bit warm" },
  { value: 6, label: "I run warm" },
] as const;

/**
 * Taste profile (build step 8): written by the AI from ratings, wears and inspo; editable by the user.
 *   core  → slow-changing taste, only moves on consistent patterns
 *   mood  → what recent signals lean toward
 *   avoid → what keeps getting rejected
 * Every change is a new version, so a bad update can be rolled back.
 */
export type Taste = { core: string; mood: string; avoid: string };
export const TASTE_SOURCES = ["ai", "user", "restore"] as const;
export type TasteVersion = Taste & {
  id: string;
  createdAt: string;
  /** "user" versions are the user's own words: the AI keeps them when it updates. */
  source: (typeof TASTE_SOURCES)[number];
  /** One line on what changed and why ("more texture: 4 good ratings on knit + corduroy"). */
  summary: string;
};

export type NewItem = Omit<Item, "id" | "createdAt" | "updatedAt">;
export type ItemPatch = Partial<Pick<Item, "status" | "fitOnMe" | "tags" | "nickname">>;
export type NewReference = Omit<Reference, "id" | "createdAt">;
export type NewOutfit = Omit<SuggestedOutfit, "id" | "createdAt" | "feedback">;
export type NewFeedback = Omit<OutfitFeedback, "at">;
export type NewWear = Omit<Wear, "id" | "createdAt">;
export type NewTasteVersion = Omit<TasteVersion, "id" | "createdAt">;

export interface Store {
  listItems(): Promise<Item[]>;
  getItem(id: string): Promise<Item | null>;
  createItem(item: NewItem): Promise<Item>;
  updateItem(id: string, patch: ItemPatch & { embedding?: number[] | null }): Promise<Item | null>;
  deleteItem(id: string): Promise<boolean>;
  /** One tap: everything in the laundry becomes available again. Returns how many changed. */
  laundryDone(): Promise<number>;

  listReferences(): Promise<Reference[]>;
  createReferences(refs: NewReference[]): Promise<Reference[]>;
  deleteReference(id: string): Promise<boolean>;

  listOutfits(limit?: number): Promise<SuggestedOutfit[]>;
  getOutfit(id: string): Promise<SuggestedOutfit | null>;
  createOutfit(outfit: NewOutfit): Promise<SuggestedOutfit>;
  /** Replaces the outfit's feedback (null clears it). Returns null if the outfit doesn't exist. */
  rateOutfit(id: string, feedback: NewFeedback | null): Promise<SuggestedOutfit | null>;

  /** Newest first (by worn date, then logging time). */
  listWears(limit?: number): Promise<Wear[]>;
  logWear(wear: NewWear): Promise<Wear>;
  deleteWear(id: string): Promise<boolean>;

  /** Newest first: the first one is the current taste profile. */
  listTasteVersions(limit?: number): Promise<TasteVersion[]>;
  saveTasteVersion(version: NewTasteVersion): Promise<TasteVersion>;
  /** New ratings + wears + saved references since a moment (null = ever). Decides when the AI updates the profile. */
  countSignalsSince(since: string | null): Promise<number>;

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Profile>): Promise<Profile>;

  putImage(bytes: Uint8Array, mediaType: string): Promise<string>;
  getImage(id: string): Promise<{ bytes: Uint8Array; mediaType: string } | null>;
  /**
   * A temporary direct link to the image in the bucket, so the browser downloads it from storage
   * instead of through our function. Only stores with a bucket have it (the local store serves bytes).
   */
  imageLink?(id: string): Promise<string | null>;
  deleteImage(id: string): Promise<void>;
}
