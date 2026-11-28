import "server-only";
import { getPool } from "@/lib/db/pool";
import { createLocalStore } from "./local-store";
import { createNeonStore } from "./neon-store";
import type { Store } from "./types";

export * from "./types";

let store: Store | null = null;

/**
 * The one place that decides where data lives.
 * DATABASE_URL set (from `neon env pull`, or Vercel env) → Neon: Postgres + Object Storage.
 * Not set → local JSON store in .data/ (offline development only).
 */
export function getStore(): Store {
  if (store) return store;
  if (process.env.DATABASE_URL) {
    store = createNeonStore(getPool());
    return store;
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is missing on Vercel. Add the Neon env vars to the Vercel project.");
  }
  store = createLocalStore();
  return store;
}

export function imageUrl(imageId: string): string {
  return `/api/images/${imageId}`;
}
