import { test } from "node:test";
import assert from "node:assert/strict";
import { cosine, normalize } from "./vector";

test("normalize gives a unit vector", () => {
  const v = normalize([3, 4]);
  assert.deepEqual(v, [0.6, 0.8]);
});

test("normalize leaves the zero vector alone", () => {
  assert.deepEqual(normalize([0, 0]), [0, 0]);
});

test("cosine: same direction is 1, opposite is -1, orthogonal is 0", () => {
  assert.equal(cosine([1, 2], [2, 4]).toFixed(6), "1.000000");
  assert.equal(cosine([1, 0], [-1, 0]), -1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
});

test("cosine rejects vectors of different sizes", () => {
  assert.throws(() => cosine([1, 2], [1, 2, 3]));
});
