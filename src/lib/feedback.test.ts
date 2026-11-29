import { test } from "node:test";
import assert from "node:assert/strict";
import { chipCounts, feedbackSchema, isoDate, suggestLaundry } from "./feedback";
import { item, outfit } from "@/lib/test/fixtures";

test("laundry is suggested for worn clothes, not shoes, coats or things already away", () => {
  assert.equal(suggestLaundry(item({ tags: { category: "top" } })), true);
  assert.equal(suggestLaundry(item({ tags: { category: "full_body" } })), true);
  assert.equal(suggestLaundry(item({ tags: { category: "shoes" } })), false);
  assert.equal(suggestLaundry(item({ tags: { category: "outerwear" } })), false);
  assert.equal(suggestLaundry(item({ tags: { category: "bottom" }, status: "laundry" })), false);
});

test("chips are counted across outfits, most frequent first", () => {
  const at = "2026-11-25T00:00:00.000Z";
  const counts = chipCounts([
    outfit({ feedback: { rating: "bad", chips: ["colors off"], note: "", at } }),
    outfit({ feedback: { rating: "nuance", chips: ["too formal", "colors off"], note: "", at } }),
    outfit(),
  ]);
  assert.deepEqual(counts, [["colors off", 2], ["too formal", 1]]);
});

test("feedback input is validated and defaulted", () => {
  assert.deepEqual(feedbackSchema.parse({ rating: "good" }), { rating: "good", chips: [], note: "" });
  assert.equal(feedbackSchema.safeParse({ rating: "meh" }).success, false);
  assert.equal(feedbackSchema.safeParse({ rating: "bad", chips: ["ugly"] }).success, false);
});

test("worn dates must be real YYYY-MM-DD dates", () => {
  assert.equal(isoDate.safeParse("2026-11-28").success, true);
  assert.equal(isoDate.safeParse("28/11/2026").success, false);
  assert.equal(isoDate.safeParse("2026-13-45").success, false);
});
