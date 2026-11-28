import "server-only";
import { createLocalStore } from "./local-store";
import type { Store } from "./types";

export * from "./types";

let store: Store | null = null;

/**
 * The one place that decides where data lives.
 * Step 1 (Neon) adds: if DATABASE_URL is set, return createNeonStore().
 */
export function getStore(): Store {
  if (store) return store;
  if (process.env.VERCEL) {
    throw new Error(
      "The local JSON store can't run on Vercel (read-only filesystem). Set up the Neon store first (build step 1).",
    );
  }
  store = createLocalStore();
  return store;
}

export function imageUrl(imageId: string): string {
  return `/api/images/${imageId}`;
}
