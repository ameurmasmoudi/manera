import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createLocalStore } from "./local-store";
import { tags } from "@/lib/test/fixtures";

async function withStore(fn: (store: ReturnType<typeof createLocalStore>) => Promise<void>) {
  const dir = await mkdtemp(path.join(tmpdir(), "manera-store-"));
  try {
    await fn(createLocalStore(dir));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const newItem = (status: "available" | "laundry" = "available") =>
  ({ imageId: "x.png", status, fitOnMe: "regular", tags: tags(), embedding: null }) as const;

test("creates, updates and deletes items", () =>
  withStore(async (store) => {
    const created = await store.createItem(newItem());
    assert.equal((await store.listItems()).length, 1);
    const updated = await store.updateItem(created.id, { status: "lent" });
    assert.equal(updated?.status, "lent");
    assert.equal(await store.deleteItem(created.id), true);
    assert.equal(await store.getItem(created.id), null);
  }));

test("concurrent writes don't overwrite each other", () =>
  withStore(async (store) => {
    await Promise.all(Array.from({ length: 20 }, () => store.createItem(newItem())));
    assert.equal((await store.listItems()).length, 20);
  }));

test("laundry done makes laundry items available", () =>
  withStore(async (store) => {
    await store.createItem(newItem("laundry"));
    await store.createItem(newItem("laundry"));
    await store.createItem(newItem("available"));
    assert.equal(await store.laundryDone(), 2);
    assert.ok((await store.listItems()).every((i) => i.status === "available"));
  }));

test("stores images and refuses ids that could escape the folder", () =>
  withStore(async (store) => {
    const id = await store.putImage(new Uint8Array([1, 2, 3]), "image/png");
    assert.deepEqual([...(await store.getImage(id))!.bytes], [1, 2, 3]);
    assert.equal(await store.getImage("../db.json"), null);
    await assert.rejects(store.putImage(new Uint8Array([1]), "image/gif"));
  }));

test("profile starts empty and merges updates", () =>
  withStore(async (store) => {
    assert.equal((await store.getProfile()).styleLine, "");
    await store.updateProfile({ styleLine: "relaxed" });
    await store.updateProfile({ bodyNotes: "tall" });
    const p = await store.getProfile();
    assert.equal(p.styleLine, "relaxed");
    assert.equal(p.bodyNotes, "tall");
  }));

const newOutfit = (itemIds: string[]) => ({
  request: "office", title: "Test", itemIds, method: { color: "tonal", silhouette: "relaxed all over" },
  reasoning: "ok", missing: null, workaround: null, stretch: false, replaces: null,
});

test("rates an outfit, replaces the rating, and clears it", () =>
  withStore(async (store) => {
    const o = await store.createOutfit(newOutfit(["a", "b"]));
    assert.equal(o.feedback, null);
    const rated = await store.rateOutfit(o.id, { rating: "nuance", chips: ["too formal"], note: "nice top" });
    assert.equal(rated?.feedback?.rating, "nuance");
    assert.deepEqual((await store.getOutfit(o.id))?.feedback?.chips, ["too formal"]);
    await store.rateOutfit(o.id, { rating: "good", chips: [], note: "" });
    assert.equal((await store.getOutfit(o.id))?.feedback?.rating, "good");
    await store.rateOutfit(o.id, null);
    assert.equal((await store.getOutfit(o.id))?.feedback, null);
    assert.equal(await store.rateOutfit("missing", null), null);
  }));

test("logs wears newest day first and deletes them", () =>
  withStore(async (store) => {
    const older = await store.logWear({ wornOn: "2026-11-20", outfitId: null, itemIds: ["a"] });
    const newer = await store.logWear({ wornOn: "2026-11-27", outfitId: "o1", itemIds: ["b"] });
    assert.deepEqual((await store.listWears()).map((w) => w.id), [newer.id, older.id]);
    assert.equal(await store.deleteWear(older.id), true);
    assert.equal(await store.deleteWear(older.id), false);
    assert.equal((await store.listWears()).length, 1);
  }));

test("taste versions: newest first, and signals are counted since a moment", () =>
  withStore(async (store) => {
    assert.equal(await store.countSignalsSince(null), 0);
    const o = await store.createOutfit(newOutfit(["a"]));
    await store.rateOutfit(o.id, { rating: "good", chips: [], note: "" });
    await store.logWear({ wornOn: "2026-11-28", outfitId: o.id, itemIds: ["a"] });
    assert.equal(await store.countSignalsSince(null), 2);

    const v1 = await store.saveTasteVersion({ source: "ai", core: "earthy", mood: "texture", avoid: "logos", summary: "first" });
    assert.equal(await store.countSignalsSince(v1.createdAt), 0);
    await new Promise((r) => setTimeout(r, 5));
    await store.logWear({ wornOn: "2026-11-29", outfitId: null, itemIds: ["a"] });
    assert.equal(await store.countSignalsSince(v1.createdAt), 1);

    const v2 = await store.saveTasteVersion({ source: "user", core: "earthy, wide trousers", mood: "", avoid: "", summary: "" });
    assert.deepEqual((await store.listTasteVersions()).map((v) => v.id), [v2.id, v1.id]);
  }));
