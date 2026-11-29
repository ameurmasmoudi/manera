import { test } from "node:test";
import assert from "node:assert/strict";
import { groupHues, hexToHsl, hueDistance, hueSpread, meanHue } from "./color";

test("hex to hsl", () => {
  assert.deepEqual(hexToHsl("#ff0000"), { h: 0, s: 1, l: 0.5 });
  assert.equal(Math.round(hexToHsl("#00f")!.h), 240);
  assert.equal(hexToHsl("#808080")!.s, 0);
  assert.equal(hexToHsl("not a color"), null);
});

test("hue distance wraps around the wheel", () => {
  assert.equal(hueDistance(350, 10), 20);
  assert.equal(hueDistance(0, 180), 180);
  assert.equal(hueSpread([10, 30, 350]), 40);
  assert.ok(Math.abs(meanHue([350, 10])) < 1e-9 || Math.abs(meanHue([350, 10]) - 360) < 1e-9);
});

test("close hues group together, far ones don't, and 355° joins 5°", () => {
  const groups = groupHues([{ h: 5 }, { h: 20 }, { h: 180 }, { h: 355 }]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.find((g) => g.length === 3)!.map((c) => c.h).sort((a, b) => a - b), [5, 20, 355]);
});
