import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonFor, weatherSeasons } from "./season";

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

test("the weather can feel like another season than the calendar", () => {
  // Tunis in December, user runs a bit warm: 14 to 20°C as it feels to them.
  assert.deepEqual(weatherSeasons(14, 20), ["spring", "fall"]);
  assert.deepEqual(weatherSeasons(2, 7), ["winter"]);
  assert.deepEqual(weatherSeasons(10, 17), ["winter", "spring", "fall"]);
  assert.deepEqual(weatherSeasons(24, 31), ["summer"]);
});
