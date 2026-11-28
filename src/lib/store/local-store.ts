import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  EMPTY_PROFILE,
  type Item, type NewItem, type NewOutfit, type NewReference, type Profile,
  type Reference, type Store, type SuggestedOutfit,
} from "./types";

/**
 * Local development store: one JSON file + an images folder under `.data/`.
 *
 * Good for building and learning (you can open db.json and see everything).
 * Not for production: Vercel's filesystem is read-only and wiped between requests.
 * Step 1 replaces this with a Neon store behind the same `Store` interface.
 */

type DbFile = {
  items: Item[];
  references: Reference[];
  outfits: SuggestedOutfit[];
  profile: Profile;
};

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MEDIA: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

export function createLocalStore(root = path.join(process.cwd(), ".data")): Store {
  const dbPath = path.join(root, "db.json");
  const imagesDir = path.join(root, "images");

  // All writes go through one queue, so two requests can't overwrite each other's changes.
  let queue: Promise<unknown> = Promise.resolve();

  async function read(): Promise<DbFile> {
    try {
      const data = JSON.parse(await readFile(dbPath, "utf8")) as Partial<DbFile>;
      return {
        items: data.items ?? [],
        references: data.references ?? [],
        outfits: data.outfits ?? [],
        profile: { ...EMPTY_PROFILE, ...data.profile },
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") {
        return { items: [], references: [], outfits: [], profile: { ...EMPTY_PROFILE } };
      }
      throw e;
    }
  }

  function mutate<T>(fn: (db: DbFile) => T): Promise<T> {
    const run = queue.then(async () => {
      const db = await read();
      const result = fn(db);
      await mkdir(root, { recursive: true });
      // Write to a temp file, then rename: a crash mid-write never leaves a half-written db.json.
      const tmp = `${dbPath}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(db, null, 2));
      await rename(tmp, dbPath);
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  }

  const now = () => new Date().toISOString();

  return {
    async listItems() {
      return (await read()).items;
    },
    async getItem(id) {
      return (await read()).items.find((i) => i.id === id) ?? null;
    },
    createItem(item: NewItem) {
      return mutate((db) => {
        const created: Item = { ...item, id: randomUUID(), createdAt: now(), updatedAt: now() };
        db.items.unshift(created);
        return created;
      });
    },
    updateItem(id, patch) {
      return mutate((db) => {
        const item = db.items.find((i) => i.id === id);
        if (!item) return null;
        Object.assign(item, patch, { updatedAt: now() });
        return item;
      });
    },
    deleteItem(id) {
      return mutate((db) => {
        const before = db.items.length;
        db.items = db.items.filter((i) => i.id !== id);
        return db.items.length < before;
      });
    },
    laundryDone() {
      return mutate((db) => {
        let changed = 0;
        for (const item of db.items) {
          if (item.status === "laundry") {
            item.status = "available";
            item.updatedAt = now();
            changed++;
          }
        }
        return changed;
      });
    },

    async listReferences() {
      return (await read()).references;
    },
    createReferences(refs: NewReference[]) {
      return mutate((db) => {
        const created = refs.map((r) => ({ ...r, id: randomUUID(), createdAt: now() }));
        db.references.unshift(...created);
        return created;
      });
    },
    deleteReference(id) {
      return mutate((db) => {
        const before = db.references.length;
        db.references = db.references.filter((r) => r.id !== id);
        return db.references.length < before;
      });
    },

    async listOutfits(limit = 50) {
      return (await read()).outfits.slice(0, limit);
    },
    createOutfit(outfit: NewOutfit) {
      return mutate((db) => {
        const created: SuggestedOutfit = { ...outfit, id: randomUUID(), createdAt: now() };
        db.outfits.unshift(created);
        return created;
      });
    },

    async getProfile() {
      return (await read()).profile;
    },
    updateProfile(patch) {
      return mutate((db) => {
        db.profile = { ...db.profile, ...patch };
        return db.profile;
      });
    },

    async putImage(bytes, mediaType) {
      const ext = EXT[mediaType];
      if (!ext) throw new Error(`Unsupported image type: ${mediaType}`);
      await mkdir(imagesDir, { recursive: true });
      const id = `${randomUUID()}.${ext}`;
      await writeFile(path.join(imagesDir, id), bytes);
      return id;
    },
    async getImage(id) {
      // Ids are generated by us; reject anything that could escape the folder.
      if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(id)) return null;
      try {
        const bytes = new Uint8Array(await readFile(path.join(imagesDir, id)));
        return { bytes, mediaType: MEDIA[id.split(".").pop()!] };
      } catch {
        return null;
      }
    },
    async deleteImage(id) {
      if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/.test(id)) return;
      await rm(path.join(imagesDir, id), { force: true });
    },
  };
}
