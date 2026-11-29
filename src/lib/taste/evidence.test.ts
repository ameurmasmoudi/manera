import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEvidence, describeVersion, shouldUpdate, tally } from "./evidence";
import { item, outfit, reference, wear } from "@/lib/test/fixtures";
import { EMPTY_PROFILE } from "@/lib/store/types";

const at = (d: string) => `2026-11-${d}T10:00:00.000Z`;

test("first profile after 3 signals, then every 10", () => {
  assert.equal(shouldUpdate(2, false), false);
  assert.equal(shouldUpdate(3, false), true);
  assert.equal(shouldUpdate(9, true), false);
  assert.equal(shouldUpdate(10, true), true);
});

test("tally counts and sorts", () => {
  assert.equal(tally(["a", "b", "a", "c", "a", "b"]), "a ×3, b ×2, c ×1");
  assert.equal(tally(["a", "b", "c"], 2), "a ×1, b ×1");
});

test("evidence counts ratings by method, color and chip, and quotes notes", () => {
  const knit = item({ id: "knit", tags: { subcategory: "knit", colors: [{ name: "cream", hex: "#eee", role: "primary" }], style_tags: ["minimal"] } });
  const tee = item({ id: "tee", tags: { subcategory: "tee", colors: [{ name: "teal", hex: "#1f7a7a", role: "primary" }], style_tags: ["sporty"] } });
  const good = (d: string) => outfit({ itemIds: ["knit"], method: { color: "tonal", silhouette: "Loose top + slim bottom" }, feedback: { rating: "good", chips: [], note: "", at: at(d) } });
  const text = buildEvidence({
    profile: { ...EMPTY_PROFILE, styleLine: "relaxed, earthy" },
    items: [knit, tee],
    outfits: [
      good("20"), good("21"),
      outfit({ title: "Teal pop", itemIds: ["tee"], method: { color: "complementary", silhouette: "relaxed all over" }, feedback: { rating: "bad", chips: ["too much", "not me"], note: "way too loud", at: at("27") } }),
      outfit({ title: "Unrated" }),
    ],
    wears: [wear({ itemIds: ["knit"], createdAt: at("28") })],
    references: [reference({ vibe: ["minimal"], createdAt: at("10") })],
    since: at("25"),
  });
  assert.match(text, /Style line: relaxed, earthy/);
  assert.match(text, /2 good, 1 bad, 0 nuance/);
  assert.match(text, /tonal: 2 good, 0 bad/);
  assert.match(text, /complementary: 0 good, 1 bad/);
  assert.match(text, /loose top \+ slim bottom: 2 good/);
  assert.match(text, /Colors in good outfits: cream ×2/);
  assert.match(text, /Colors in bad outfits: teal ×1/);
  assert.match(text, /Chips \(what was off\): too much ×1, not me ×1/);
  assert.match(text, /"way too loud" on Teal pop/);
  assert.match(text, /Most worn: white tee ×1|Most worn: cream knit ×1/);
  assert.match(text, /Saved inspo \(1 outfits/);
  // Only signals after `since` are "new": the bad rating and the wear, not the older good ones or the inspo.
  assert.match(text, /New since the last update \(2\)/);
  assert.match(text, /RATED BAD: Teal pop/);
  assert.match(text, /WORE/);
  assert.doesNotMatch(text, /RATED GOOD/);
});

test("with no data the evidence says so instead of inventing", () => {
  const text = buildEvidence({ profile: EMPTY_PROFILE, items: [], outfits: [], wears: [], references: [], since: null });
  assert.match(text, /Ratings\nNone yet/);
  assert.match(text, /New since the last update \(0\)/);
  assert.match(describeVersion(undefined), /first one/);
});
