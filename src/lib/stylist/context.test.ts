import { test } from "node:test";
import assert from "node:assert/strict";
import { renderContext, wardrobePool, wardrobeSummary } from "./context";
import { item, outfit, wear } from "@/lib/test/fixtures";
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

test("unavailable items stay off the wardrobe list, but are named with where they are", () => {
  const winter = Array.from({ length: 12 }, (_, n) => item({ id: `w${n}`, tags: { seasons: ["winter", "fall"] } }));
  const text = renderContext({
    profile: { ...EMPTY_PROFILE, styleLine: "clean and relaxed" },
    items: [
      item({ id: "visible", nickname: "wedding blazer", tags: { seasons: ["fall"] } }),
      item({ id: "hidden", status: "lent", tags: { seasons: ["fall"] } }),
      item({ id: "linen", tags: { subcategory: "linen shirt", seasons: ["summer"] } }),
      item({ id: "gone", status: "retired" }),
      ...winter,
    ],
    outfits: [],
    wears: [],
    season: "fall",
    weather: "clear, 12°C",
    now: new Date("2026-11-28T10:00:00Z"),
  });
  assert.match(text, /visible \| top\/tee "wedding blazer" \|/); // the nickname is on the item line
  assert.doesNotMatch(text, /hidden \|/);
  assert.match(text, /- hidden: .* → lent to someone: can't be used/);
  assert.match(text, /- linen: .* → off-season \(summer piece\): usable if the user asks for it/);
  assert.doesNotMatch(text, /gone/);
  assert.match(text, /clean and relaxed/);
  assert.match(text, /clear, 12°C/);
});

test("the context shows ratings with chips, notes and repeated patterns", () => {
  const tee = item({ id: "tee", tags: { subcategory: "tee" } });
  const at = "2026-11-25T00:00:00.000Z";
  const text = renderContext({
    profile: EMPTY_PROFILE,
    items: [tee],
    outfits: [
      outfit({ title: "Safe navy", itemIds: ["tee"], feedback: { rating: "nuance", chips: ["too boring"], note: "fine but flat", at } }),
      outfit({ title: "Grey on grey", itemIds: ["tee", "gone"], feedback: { rating: "bad", chips: ["too boring", "not me"], note: "", at } }),
      outfit({ title: "Never rated" }),
    ],
    wears: [],
    season: "fall",
    weather: "clear",
    now: new Date("2026-11-28T10:00:00Z"),
  });
  assert.match(text, /NUANCE: Safe navy .*white tee → too boring · "fine but flat"/);
  assert.match(text, /BAD: Grey on grey .*white tee, deleted item → too boring, not me/);
  assert.match(text, /Patterns: too boring ×2, not me ×1/);
  assert.doesNotMatch(text, /: Never rated \(/);
});

test("the context lists recent wears and says the log is incomplete", () => {
  const text = renderContext({
    profile: EMPTY_PROFILE,
    items: [item({ id: "jeans", tags: { category: "bottom", subcategory: "jeans", colors: [{ name: "blue", hex: "#33f", role: "primary" }] } })],
    outfits: [],
    wears: [wear({ wornOn: "2026-11-27", itemIds: ["jeans"] })],
    season: "fall",
    weather: "clear",
    now: new Date("2026-11-28T10:00:00Z"),
  });
  assert.match(text, /- 2026-11-27: blue jeans/);
  assert.match(text, /incomplete/);
  assert.match(text, /Date: 2026-11-28 \(Saturday\)/);
});

test("the context includes the taste profile when one exists", () => {
  const common = { profile: EMPTY_PROFILE, items: [], outfits: [], wears: [], season: "fall" as const, weather: "clear", now: new Date("2026-11-28T10:00:00Z") };
  assert.match(renderContext(common), /Taste profile: not built yet/);
  const text = renderContext({
    ...common,
    taste: { id: "t", createdAt: "2026-11-28T00:00:00.000Z", source: "ai", core: "Earth tones, one textured piece.", mood: "Wide trousers.", avoid: "Loud contrast.", summary: "" },
  });
  assert.match(text, /- Core: Earth tones, one textured piece\./);
  assert.match(text, /- Current mood: Wide trousers\./);
  assert.match(text, /- Avoid: Loud contrast\./);
});

test("the context shows wardrobe usage hints as a small edge", () => {
  const text = renderContext({
    profile: EMPTY_PROFILE, items: [item({ id: "forgotten", tags: { subcategory: "linen shirt" } })],
    outfits: [], wears: [], season: "fall", weather: "clear", now: new Date("2026-11-28T10:00:00Z"),
  });
  assert.match(text, /Rarely used lately: forgotten \(white linen shirt\)\. Small edge only/);
  assert.match(text, /Never force one in/);
});

test("the pool adds what the weather feels like to the calendar season", () => {
  const winterCoat = item({ id: "coat", tags: { seasons: ["winter"] } });
  const lightJacket = item({ id: "light", tags: { seasons: ["spring", "fall"] } });
  const fillers = Array.from({ length: 12 }, (_, n) => item({ id: `w${n}`, tags: { seasons: ["winter"] } }));
  const ids = (alsoSeasons: ("spring" | "fall")[]) => wardrobePool([winterCoat, lightJacket, ...fillers], "winter", alsoSeasons).map((i) => i.id);
  assert.ok(!ids([]).includes("light"));
  assert.ok(ids(["spring", "fall"]).includes("light") && ids(["spring", "fall"]).includes("coat"));
});
