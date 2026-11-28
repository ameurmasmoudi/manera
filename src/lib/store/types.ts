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
export type NewOutfit = Omit<SuggestedOutfit, "id" | "createdAt">;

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
  createOutfit(outfit: NewOutfit): Promise<SuggestedOutfit>;

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Profile>): Promise<Profile>;

  putImage(bytes: Uint8Array, mediaType: string): Promise<string>;
  getImage(id: string): Promise<{ bytes: Uint8Array; mediaType: string } | null>;
  deleteImage(id: string): Promise<void>;
}
