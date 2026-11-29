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

export type OutfitMethod = { color: string; silhouette: string };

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
  /** Summarized taste profile (core / mood / avoid). Empty until the memory step exists. */
  tasteProfile: string;
  /** Used for weather and hemisphere-aware seasons. Optional. */
  location: { label: string; lat: number; lon: number } | null;
};

export const EMPTY_PROFILE: Profile = { styleLine: "", bodyNotes: "", tasteProfile: "", location: null };

export type NewItem = Omit<Item, "id" | "createdAt" | "updatedAt">;
export type ItemPatch = Partial<Pick<Item, "status" | "fitOnMe" | "tags">>;
export type NewReference = Omit<Reference, "id" | "createdAt">;
export type NewOutfit = Omit<SuggestedOutfit, "id" | "createdAt" | "feedback">;
export type NewFeedback = Omit<OutfitFeedback, "at">;
export type NewWear = Omit<Wear, "id" | "createdAt">;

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

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Profile>): Promise<Profile>;

  putImage(bytes: Uint8Array, mediaType: string): Promise<string>;
  getImage(id: string): Promise<{ bytes: Uint8Array; mediaType: string } | null>;
  deleteImage(id: string): Promise<void>;
}
