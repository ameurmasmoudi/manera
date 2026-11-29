import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { Files } from "files-sdk";
import {
  EMPTY_PROFILE,
  type Item, type NewItem, type NewOutfit, type NewReference, type NewTasteVersion, type NewWear, type OutfitFeedback, type Profile,
  type Reference, type Store, type SuggestedOutfit, type TasteVersion, type Wear,
} from "./types";

/**
 * Production store: Lakebase Postgres (rows) + Neon Object Storage (images), on the same branch.
 * Rows keep only the object key (image_id). Same contract as local-store.ts.
 *
 * Embeddings are stored as real[] and compared in JS, like the local store:
 * a personal wardrobe is a few hundred rows. Switch to pgvector when that stops being true.
 */

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const IMAGE_ID = /^[0-9a-f-]{36}\.(png|jpg|webp)$/;
const MEDIA: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

/** Signed image links last a day; see imageLink. */
export const LINK_TTL_S = 24 * 3600;
const links = new Map<string, { url: string; until: number }>();

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : d);

type ItemRow = {
  id: string; created_at: Date; updated_at: Date; image_id: string;
  status: Item["status"]; fit_on_me: Item["fitOnMe"]; tags: Item["tags"]; nickname: string | null; embedding: number[] | null;
};
const toItem = (r: ItemRow): Item => ({
  id: r.id, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), imageId: r.image_id,
  status: r.status, fitOnMe: r.fit_on_me, tags: r.tags, nickname: r.nickname, embedding: r.embedding,
});

type ReferenceRow = {
  id: string; created_at: Date; image_id: string; screenshot_id: string; who: string; annotation: string;
  pieces: Reference["pieces"]; key_pieces: string[]; formality: number; seasons: Reference["seasons"];
  vibe: string[]; colors: Reference["colors"]; embedding: number[] | null;
};
const toReference = (r: ReferenceRow): Reference => ({
  id: r.id, createdAt: iso(r.created_at), imageId: r.image_id, screenshotId: r.screenshot_id, who: r.who,
  annotation: r.annotation, pieces: r.pieces, keyPieces: r.key_pieces, formality: r.formality,
  seasons: r.seasons, vibe: r.vibe, colors: r.colors, embedding: r.embedding,
});

type OutfitRow = {
  id: string; created_at: Date; request: string; title: string; item_ids: string[]; method: SuggestedOutfit["method"];
  reasoning: string; missing: string | null; workaround: string | null; stretch: boolean; replaces: string | null;
  rating: OutfitFeedback["rating"] | null; rating_chips: OutfitFeedback["chips"]; rating_note: string; rated_at: Date | null;
};
const toOutfit = (r: OutfitRow): SuggestedOutfit => ({
  id: r.id, createdAt: iso(r.created_at), request: r.request, title: r.title, itemIds: r.item_ids,
  method: r.method, reasoning: r.reasoning, missing: r.missing, workaround: r.workaround,
  stretch: r.stretch, replaces: r.replaces,
  feedback: r.rating
    ? { rating: r.rating, chips: r.rating_chips, note: r.rating_note, at: iso(r.rated_at ?? r.created_at) }
    : null,
});

type WearRow = { id: string; created_at: Date; worn_on: string; outfit_id: string | null; item_ids: string[] };
const toWear = (r: WearRow): Wear => ({
  id: r.id, createdAt: iso(r.created_at), wornOn: r.worn_on, outfitId: r.outfit_id, itemIds: r.item_ids,
});

const ITEM_COLS = "id, created_at, updated_at, image_id, status, fit_on_me, tags, nickname, embedding";
const REF_COLS = "id, created_at, image_id, screenshot_id, who, annotation, pieces, key_pieces, formality, seasons, vibe, colors, embedding";
const OUTFIT_COLS =
  "id, created_at, request, title, item_ids, method, reasoning, missing, workaround, stretch, replaces, " +
  "rating, rating_chips, rating_note, rated_at";
type TasteRow = { id: string; created_at: Date; source: TasteVersion["source"]; core: string; mood: string; avoid: string; summary: string };
const toTaste = (r: TasteRow): TasteVersion => ({
  id: r.id, createdAt: iso(r.created_at), source: r.source, core: r.core, mood: r.mood, avoid: r.avoid, summary: r.summary,
});
const TASTE_COLS = "id, created_at, source, core, mood, avoid, summary";

// worn_on as text: pg turns a date into a JS Date at local midnight, which shifts the day across time zones.
const WEAR_COLS = "id, created_at, worn_on::text AS worn_on, outfit_id, item_ids";
const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function createNeonStore(pool: Pool, bucket = "uploads"): Store {
  // Endpoint, region and credentials come from the AWS_* vars `neon env pull` writes.
  // files-sdk is ESM-only: a dynamic import keeps CLI scripts (tsx, CommonJS) working too.
  let filesPromise: Promise<Files> | null = null;
  const getFiles = () =>
    (filesPromise ??= Promise.all([import("files-sdk"), import("files-sdk/neon")]).then(
      ([{ Files }, { neon }]) => new Files({ adapter: neon({ bucket }) }),
    ));
  const isNotFound = async (e: unknown) => {
    const { FilesError } = await import("files-sdk");
    return e instanceof FilesError && e.code === "NotFound";
  };
  const json = (v: unknown) => JSON.stringify(v);

  return {
    async listItems() {
      const { rows } = await pool.query<ItemRow>(`SELECT ${ITEM_COLS} FROM items ORDER BY created_at DESC`);
      return rows.map(toItem);
    },
    async getItem(id) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query<ItemRow>(`SELECT ${ITEM_COLS} FROM items WHERE id = $1`, [id]);
      return rows[0] ? toItem(rows[0]) : null;
    },
    async createItem(item: NewItem) {
      const { rows } = await pool.query<ItemRow>(
        `INSERT INTO items (image_id, status, fit_on_me, tags, nickname, embedding)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${ITEM_COLS}`,
        [item.imageId, item.status, item.fitOnMe, json(item.tags), item.nickname ?? null, item.embedding],
      );
      return toItem(rows[0]);
    },
    async updateItem(id, patch) {
      if (!isUuid(id)) return null;
      // Only touch the columns present in the patch (undefined = keep).
      const { rows } = await pool.query<ItemRow>(
        `UPDATE items SET
           status    = COALESCE($2, status),
           fit_on_me = COALESCE($3, fit_on_me),
           tags      = COALESCE($4::jsonb, tags),
           embedding = CASE WHEN $5::boolean THEN $6::real[] ELSE embedding END,
           nickname  = CASE WHEN $7::boolean THEN $8 ELSE nickname END,
           updated_at = now()
         WHERE id = $1 RETURNING ${ITEM_COLS}`,
        [id, patch.status ?? null, patch.fitOnMe ?? null, patch.tags ? json(patch.tags) : null,
          "embedding" in patch, patch.embedding ?? null, "nickname" in patch, patch.nickname ?? null],
      );
      return rows[0] ? toItem(rows[0]) : null;
    },
    async deleteItem(id) {
      if (!isUuid(id)) return false;
      const { rowCount } = await pool.query("DELETE FROM items WHERE id = $1", [id]);
      return (rowCount ?? 0) > 0;
    },
    async laundryDone() {
      const { rowCount } = await pool.query(
        "UPDATE items SET status = 'available', updated_at = now() WHERE status = 'laundry'",
      );
      return rowCount ?? 0;
    },

    async listReferences() {
      const { rows } = await pool.query<ReferenceRow>(`SELECT ${REF_COLS} FROM style_references ORDER BY created_at DESC`);
      return rows.map(toReference);
    },
    async createReferences(refs: NewReference[]) {
      if (refs.length === 0) return [];
      const client = await pool.connect();
      try {
        // All outfits from one screenshot are saved together, or not at all.
        await client.query("BEGIN");
        const created: Reference[] = [];
        for (const r of refs) {
          const { rows } = await client.query<ReferenceRow>(
            `INSERT INTO style_references
               (image_id, screenshot_id, who, annotation, pieces, key_pieces, formality, seasons, vibe, colors, embedding)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${REF_COLS}`,
            [r.imageId, r.screenshotId, r.who, r.annotation, json(r.pieces), r.keyPieces, r.formality,
              r.seasons, r.vibe, r.colors, r.embedding],
          );
          created.push(toReference(rows[0]));
        }
        await client.query("COMMIT");
        return created;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
    async deleteReference(id) {
      if (!isUuid(id)) return false;
      const { rowCount } = await pool.query("DELETE FROM style_references WHERE id = $1", [id]);
      return (rowCount ?? 0) > 0;
    },

    async listOutfits(limit = 50) {
      const { rows } = await pool.query<OutfitRow>(
        `SELECT ${OUTFIT_COLS} FROM suggested_outfits ORDER BY created_at DESC LIMIT $1`, [limit],
      );
      return rows.map(toOutfit);
    },
    async getOutfit(id) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query<OutfitRow>(`SELECT ${OUTFIT_COLS} FROM suggested_outfits WHERE id = $1`, [id]);
      return rows[0] ? toOutfit(rows[0]) : null;
    },
    async createOutfit(o: NewOutfit) {
      const { rows } = await pool.query<OutfitRow>(
        `INSERT INTO suggested_outfits (request, title, item_ids, method, reasoning, missing, workaround, stretch, replaces)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${OUTFIT_COLS}`,
        [o.request, o.title, o.itemIds, json(o.method), o.reasoning, o.missing, o.workaround, o.stretch, o.replaces],
      );
      return toOutfit(rows[0]);
    },
    async rateOutfit(id, f) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query<OutfitRow>(
        `UPDATE suggested_outfits
         SET rating = $2, rating_chips = $3, rating_note = $4, rated_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() END
         WHERE id = $1 RETURNING ${OUTFIT_COLS}`,
        [id, f?.rating ?? null, f?.chips ?? [], f?.note ?? ""],
      );
      return rows[0] ? toOutfit(rows[0]) : null;
    },

    async listWears(limit = 50) {
      const { rows } = await pool.query<WearRow>(
        `SELECT ${WEAR_COLS} FROM wears ORDER BY worn_on DESC, created_at DESC LIMIT $1`, [limit],
      );
      return rows.map(toWear);
    },
    async logWear(w: NewWear) {
      const { rows } = await pool.query<WearRow>(
        `INSERT INTO wears (worn_on, outfit_id, item_ids) VALUES ($1, $2, $3) RETURNING ${WEAR_COLS}`,
        [w.wornOn, w.outfitId && isUuid(w.outfitId) ? w.outfitId : null, w.itemIds],
      );
      return toWear(rows[0]);
    },
    async deleteWear(id) {
      if (!isUuid(id)) return false;
      const { rowCount } = await pool.query("DELETE FROM wears WHERE id = $1", [id]);
      return (rowCount ?? 0) > 0;
    },

    async listTasteVersions(limit = 20) {
      const { rows } = await pool.query<TasteRow>(
        `SELECT ${TASTE_COLS} FROM taste_versions ORDER BY created_at DESC LIMIT $1`, [limit],
      );
      return rows.map(toTaste);
    },
    async saveTasteVersion(v: NewTasteVersion) {
      const { rows } = await pool.query<TasteRow>(
        `INSERT INTO taste_versions (source, core, mood, avoid, summary) VALUES ($1, $2, $3, $4, $5) RETURNING ${TASTE_COLS}`,
        [v.source, v.core, v.mood, v.avoid, v.summary],
      );
      return toTaste(rows[0]);
    },
    async countSignalsSince(since) {
      const t = since ?? "-infinity";
      const { rows } = await pool.query<{ n: number }>(
        `SELECT (SELECT count(*) FROM suggested_outfits WHERE rated_at > $1)
              + (SELECT count(*) FROM wears WHERE created_at > $1)
              + (SELECT count(*) FROM style_references WHERE created_at > $1) AS n`,
        [t],
      );
      return Number(rows[0].n);
    },

    async getProfile() {
      const { rows } = await pool.query<{ data: Partial<Profile> }>("SELECT data FROM profile WHERE id = 1");
      return { ...EMPTY_PROFILE, ...rows[0]?.data };
    },
    async updateProfile(patch) {
      // jsonb || merges the patch into the saved profile in one statement.
      const { rows } = await pool.query<{ data: Partial<Profile> }>(
        `INSERT INTO profile (id, data) VALUES (1, $1::jsonb)
         ON CONFLICT (id) DO UPDATE SET data = profile.data || EXCLUDED.data
         RETURNING data`,
        [json(patch)],
      );
      return { ...EMPTY_PROFILE, ...rows[0].data };
    },

    async putImage(bytes, mediaType) {
      const ext = EXT[mediaType];
      if (!ext) throw new Error(`Unsupported image type: ${mediaType}`);
      const id = `${randomUUID()}.${ext}`;
      // An image id never changes content, so browsers may keep it for good.
      await (await getFiles()).upload(id, bytes, { contentType: mediaType, cacheControl: "private, max-age=31536000, immutable" });
      return id;
    },
    async getImage(id) {
      if (!IMAGE_ID.test(id)) return null;
      try {
        const file = await (await getFiles()).download(id);
        return { bytes: new Uint8Array(await file.arrayBuffer()), mediaType: MEDIA[id.split(".").pop()!] };
      } catch (e) {
        if (await isNotFound(e)) return null;
        throw e;
      }
    },
    async imageLink(id) {
      if (!IMAGE_ID.test(id)) return null;
      // Reuse a link while it has more than half its life left: a stable URL keeps the browser cache useful.
      const cached = links.get(id);
      if (cached && cached.until - Date.now() > LINK_TTL_S * 500) return cached.url;
      const url = await (await getFiles()).url(id, { expiresIn: LINK_TTL_S });
      links.set(id, { url, until: Date.now() + LINK_TTL_S * 1000 });
      return url;
    },
    async deleteImage(id) {
      if (!IMAGE_ID.test(id)) return;
      links.delete(id);
      await (await getFiles()).delete(id);
    },
  };
}
