import { test } from "node:test";
import assert from "node:assert/strict";
import { renderContext, wardrobePool, wardrobeSummary } from "./context";
import { item } from "@/lib/test/fixtures";
import { EMPTY_PROFILE } from "@/lib/store/types";

test("the pool only contains available items", () => {
  const items = [item({ id: "ok" }), item({ id: "wash", status: "laundry" }), item({ id: "box", status: "stored" })];
  assert.deepEqual(wardrobePool(items, "summer").map((i) => i.id), ["ok"]);
});

test("the pool filters by season, but falls back to everything when too few match", () => {
  const winter = Array.from({ length: 12 }, () => item({ tags: { seasons: ["winter"] } }));
  const summer = item({ id: "summer-only", tags: { seasons: ["summer"] } });
  assert.equal(wardrobePool([...winter, summer], "winter").length, 12);
  assert.equal(wardrobePool([item({ tags: { seasons: ["winter"] } }), summer], "summer").length, 2);
});

test("the summary counts categories and names gaps", () => {
  const s = wardrobeSummary([item(), item({ status: "laundry" })]);
  assert.match(s, /1 available items: 1 top/);
  assert.match(s, /1 unavailable/);
  assert.match(s, /No available bottom, shoes, outerwear/);
});

test("the context never includes unavailable items", () => {
  const text = renderContext({
    profile: { ...EMPTY_PROFILE, styleLine: "clean and relaxed" },
    items: [item({ id: "visible" }), item({ id: "hidden", status: "lent" })],
    outfits: [],
    season: "fall",
    weather: "clear, 12°C",
    now: new Date("2026-11-28T10:00:00Z"),
  });
  assert.match(text, /visible \|/);
  assert.doesNotMatch(text, /hidden \|/);
  assert.match(text, /clean and relaxed/);
  assert.match(text, /clear, 12°C/);
});
