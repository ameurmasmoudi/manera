import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  EMPTY_PROFILE,
  type Item, type NewItem, type NewOutfit, type NewReference, type NewTasteVersion, type NewWear, type Profile,
  type Reference, type Store, type SuggestedOutfit, type TasteVersion, type Wear,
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
  wears: Wear[];
  taste: TasteVersion[];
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
        // Outfits saved before ratings existed have no feedback field.
        outfits: (data.outfits ?? []).map((o) => ({ ...o, feedback: o.feedback ?? null })),
        wears: data.wears ?? [],
        taste: data.taste ?? [],
        profile: { ...EMPTY_PROFILE, ...data.profile },
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") {
        return { items: [], references: [], outfits: [], wears: [], taste: [], profile: { ...EMPTY_PROFILE } };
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
    async getOutfit(id) {
      return (await read()).outfits.find((o) => o.id === id) ?? null;
    },
    createOutfit(outfit: NewOutfit) {
      return mutate((db) => {
        const created: SuggestedOutfit = { ...outfit, id: randomUUID(), createdAt: now(), feedback: null };
        db.outfits.unshift(created);
        return created;
      });
    },
    rateOutfit(id, feedback) {
      return mutate((db) => {
        const outfit = db.outfits.find((o) => o.id === id);
        if (!outfit) return null;
        outfit.feedback = feedback ? { ...feedback, at: now() } : null;
        return outfit;
      });
    },

    async listWears(limit = 50) {
      const { wears } = await read();
      return [...wears]
        .sort((a, b) => b.wornOn.localeCompare(a.wornOn) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    logWear(wear: NewWear) {
      return mutate((db) => {
        const created: Wear = { ...wear, id: randomUUID(), createdAt: now() };
        db.wears.push(created);
        return created;
      });
    },
    deleteWear(id) {
      return mutate((db) => {
        const before = db.wears.length;
        db.wears = db.wears.filter((w) => w.id !== id);
        return db.wears.length < before;
      });
    },

    async listTasteVersions(limit = 20) {
      return (await read()).taste.slice(0, limit);
    },
    saveTasteVersion(v: NewTasteVersion) {
      return mutate((db) => {
        const created: TasteVersion = { ...v, id: randomUUID(), createdAt: now() };
        db.taste.unshift(created);
        return created;
      });
    },
    async countSignalsSince(since) {
      const db = await read();
      const after = (t: string | null | undefined) => !!t && (!since || t > since);
      return db.outfits.filter((o) => after(o.feedback?.at)).length +
        db.wears.filter((w) => after(w.createdAt)).length +
        db.references.filter((r) => after(r.createdAt)).length;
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
