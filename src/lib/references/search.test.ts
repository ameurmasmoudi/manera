import { test } from "node:test";
import assert from "node:assert/strict";
import { DUPLICATE_SCORE, findDuplicate, searchReferences } from "./search";
import { reference } from "@/lib/test/fixtures";

const cozy = reference({ id: "cozy", seasons: ["winter"], formality: 2, vibe: ["relaxed"], embedding: [1, 0, 0] });
const sharp = reference({ id: "sharp", seasons: ["fall", "winter"], formality: 4, vibe: ["minimal"], embedding: [0, 1, 0] });
const summer = reference({ id: "summer", seasons: ["summer"], formality: 2, vibe: ["relaxed"], embedding: [0.9, 0.1, 0] });
const refs = [cozy, sharp, summer];

test("filters by season, formality and vibe", () => {
  assert.deepEqual(searchReferences(refs, { season: "winter" }).results.map((r) => r.id), ["cozy", "sharp"]);
  assert.deepEqual(searchReferences(refs, { formality: { min: 3, max: 5 } }).results.map((r) => r.id), ["sharp"]);
  assert.deepEqual(searchReferences(refs, { vibe: ["Relaxed"] }).results.map((r) => r.id), ["cozy", "summer"]);
});

test("ranks by similarity when a query vector is given", () => {
  const { results } = searchReferences(refs, { queryVector: [1, 0, 0] });
  assert.deepEqual(results.map((r) => r.id), ["cozy", "summer"]); // "sharp" is orthogonal: below MIN_SCORE
  assert.equal(results[0].match_score, 1);
});

test("combines filters and similarity (hybrid)", () => {
  const { results } = searchReferences(refs, { queryVector: [1, 0, 0], season: "summer" });
  assert.deepEqual(results.map((r) => r.id), ["summer"]);
});

test("caps the limit at 5 and at least 1", () => {
  const many = Array.from({ length: 30 }, () => reference());
  assert.equal(searchReferences(many, { limit: 100 }).results.length, 5);
  assert.equal(searchReferences(many, { limit: 0 }).results.length, 1);
});

test("empty results come with a hint the agent can act on", () => {
  assert.match(searchReferences([], {}).hint!, /no saved references/);
  assert.match(searchReferences(refs, { season: "spring" }).hint!, /season filter/);
  assert.match(searchReferences(refs, { queryVector: [0, 0, 1] }).hint!, /broader query/);
});

test("finds near-duplicates only above the threshold", () => {
  assert.equal(findDuplicate(refs, [1, 0, 0])?.id, "cozy");
  const notQuite = [Math.cos(0.5), Math.sin(0.5), 0]; // ~0.88 similar to cozy
  assert.ok(Math.cos(0.5) < DUPLICATE_SCORE);
  assert.equal(findDuplicate([cozy], notQuite), null);
});

test("defaults to 3 results, without piece lists, with usage guidance", () => {
  const many = Array.from({ length: 10 }, () => reference());
  const out = searchReferences(many, {});
  assert.equal(out.results.length, 3);
  assert.equal("key_pieces" in out.results[0], false);
  assert.match(out.how_to_use!, /Ideas, not templates/);
});
