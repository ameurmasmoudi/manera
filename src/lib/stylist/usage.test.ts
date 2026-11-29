import { test } from "node:test";
import assert from "node:assert/strict";
import { overused, rarelyUsed } from "./usage";
import { item, outfit, wear } from "@/lib/test/fixtures";

const today = "2026-11-29";

test("rarely used: not worn in 30+ days and not suggested lately, never-used first, shoes excluded", () => {
  const never = item({ id: "never" });
  const old = item({ id: "old" });
  const fresh = item({ id: "fresh" });
  const suggested = item({ id: "suggested" });
  const shoes = item({ id: "shoes", tags: { category: "shoes" } });
  const wears = [wear({ wornOn: "2026-10-01", itemIds: ["old"] }), wear({ wornOn: "2026-11-25", itemIds: ["fresh"] })];
  const outfits = [outfit({ itemIds: ["suggested"] })];
  const rare = rarelyUsed([old, never, fresh, suggested, shoes], outfits, wears, today);
  assert.deepEqual(rare.map((i) => i.id), ["never", "old"]);
});

test("rarely used is capped so it stays a nudge", () => {
  const many = Array.from({ length: 12 }, () => item());
  assert.equal(rarelyUsed(many, [], [], today).length, 5);
});

test("overused: 3+ of the last 10 suggestions, only when there are real alternatives", () => {
  const jeans = item({ id: "jeans", tags: { category: "bottom" } });
  const chinos = item({ id: "chinos", tags: { category: "bottom" } });
  const tee = item({ id: "tee" });
  const outfits = [1, 2, 3].map(() => outfit({ itemIds: ["jeans", "tee"] }));
  // Only one other bottom: repeating the jeans is unavoidable, so no flag. Tee has no alternatives either.
  assert.deepEqual(overused([jeans, chinos, tee], outfits), []);
  const cords = item({ id: "cords", tags: { category: "bottom" } });
  assert.deepEqual(overused([jeans, chinos, cords, tee], outfits).map((i) => i.id), ["jeans"]);
  // An edit doesn't count against itself.
  assert.deepEqual(overused([jeans, chinos, cords, tee], outfits, outfits[0].id), []);
});
