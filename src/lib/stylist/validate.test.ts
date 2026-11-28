import { test } from "node:test";
import assert from "node:assert/strict";
import { validateOutfit } from "./validate";
import { item } from "@/lib/test/fixtures";

const tee = item({ id: "tee" });
const jeans = item({ id: "jeans", tags: { category: "bottom", subcategory: "jeans" } });
const chinos = item({ id: "chinos", tags: { category: "bottom", subcategory: "chinos" } });
const sneakers = item({ id: "sneakers", tags: { category: "shoes", subcategory: "sneakers" } });
const boots = item({ id: "boots", tags: { category: "shoes", subcategory: "boots" } });
const dirty = item({ id: "dirty", status: "laundry", tags: { subcategory: "hoodie" } });
const dress = item({ id: "dress", tags: { category: "full_body", subcategory: "jumpsuit" } });
const all = [tee, jeans, chinos, sneakers, boots, dirty, dress];

test("a normal outfit passes", () => {
  assert.deepEqual(validateOutfit(["tee", "jeans", "sneakers"], all), []);
});

test("rejects invented and unavailable items", () => {
  assert.match(validateOutfit(["tee", "ghost"], all)[0], /Unknown item id "ghost"/);
  assert.match(validateOutfit(["dirty", "jeans"], all)[0], /laundry/);
});

test("rejects duplicates, two bottoms, two pairs of shoes", () => {
  assert.ok(validateOutfit(["tee", "tee", "jeans"], all).some((e) => /twice/.test(e)));
  assert.ok(validateOutfit(["tee", "jeans", "chinos"], all).some((e) => /more than one bottom/.test(e)));
  assert.ok(validateOutfit(["tee", "jeans", "sneakers", "boots"], all).some((e) => /pair of shoes/.test(e)));
});

test("needs a top and a bottom, unless it's a full-body piece", () => {
  assert.ok(validateOutfit(["jeans", "sneakers"], all).some((e) => /no top/.test(e)));
  assert.deepEqual(validateOutfit(["dress", "sneakers"], all), []);
});
