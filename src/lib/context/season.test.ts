import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonFor } from "./season";

test("northern hemisphere seasons", () => {
  assert.equal(seasonFor(new Date(2026, 0, 15)), "winter");
  assert.equal(seasonFor(new Date(2026, 3, 15)), "spring");
  assert.equal(seasonFor(new Date(2026, 6, 15)), "summer");
  assert.equal(seasonFor(new Date(2026, 10, 28), 48.8), "fall");
});

test("southern hemisphere is flipped", () => {
  assert.equal(seasonFor(new Date(2026, 0, 15), -33.9), "summer");
  assert.equal(seasonFor(new Date(2026, 6, 15), -33.9), "winter");
});
