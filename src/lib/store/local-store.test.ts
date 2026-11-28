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
