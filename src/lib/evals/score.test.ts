import { test } from "node:test";
import assert from "node:assert/strict";
import { checkExpectations, outfitWarmth, processMetrics, type RunRecord, type ToolCallRecord } from "./score";
import { item } from "@/lib/test/fixtures";

const tee = item({ id: "tee", tags: { warmth: 1, formality: 2 } });
const jeans = item({ id: "jeans", tags: { category: "bottom", formality: 2 } });
const coat = item({ id: "coat", tags: { category: "outerwear", warmth: 5, formality: 4 } });
const items = [tee, jeans, coat];

const propose = (turn: number, step: number, outfitId: string, ids: string[], extra: Record<string, unknown> = {}): ToolCallRecord => ({
  turn, step, tool: "propose_outfit", input: { item_ids: ids },
  output: { ok: true, outfit_id: outfitId, items: ids.map((id) => ({ id })), replaces: null, missing: null, inspired_by: null, ...extra },
});
const evaluate = (turn: number, step: number, ids: string[]): ToolCallRecord => ({ turn, step, tool: "evaluate_outfit", input: { item_ids: ids }, output: { verdict: "ok" } });
const run = (calls: ToolCallRecord[], steps = [4], text = "Done."): RunRecord => ({ calls, steps, text, maxSteps: 12 });

test("expectations: count, exclusions, formality, outerwear", () => {
  const r = run([evaluate(0, 0, ["tee", "jeans"]), propose(0, 1, "o1", ["tee", "jeans"])]);
  const res = checkExpectations({ outfits: [1, 3], exclude: ["coat"], formality: { min: 3 }, outerwear: true }, r, items);
  const byName = Object.fromEntries(res.map((e) => [e.name, e.pass]));
  assert.deepEqual(byName, { "outfit count": true, "avoids excluded items": true, "formality in range": false, "outerwear (or says missing)": false });
});

test("expectations: inspo use and missing pieces", () => {
  const r = run([{ turn: 0, step: 0, tool: "search_references", input: {}, output: { results: [] } }, propose(0, 1, "o1", ["tee", "jeans"], { missing: "a coat" })]);
  const res = checkExpectations({ inspo: "forbidden", missingOrNone: true, someMissing: true }, r, items);
  assert.deepEqual(res.map((e) => e.pass), [false, true, true]);
});

test("follow-up edit: replaces an earlier outfit and is warmer", () => {
  const r = run([propose(0, 1, "o1", ["tee", "jeans"]), propose(1, 1, "o2", ["tee", "jeans", "coat"], { replaces: "o1" })], [3, 3]);
  const res = checkExpectations({ replaces: true, warmer: true }, r, items);
  assert.ok(res.every((e) => e.pass), JSON.stringify(res));
  const byId = new Map(items.map((i) => [i.id, i]));
  assert.equal(outfitWarmth(["tee", "coat"], byId), 6);
  assert.equal(outfitWarmth(["tee", "coat", "jeans"], byId), 6 + jeans.tags.warmth); // warmer trousers count too
});

test("process: verified share, rejections, step limit", () => {
  const r = run([
    evaluate(0, 0, ["jeans", "tee"]),
    propose(0, 1, "o1", ["tee", "jeans"]),
    propose(0, 1, "o2", ["tee", "coat"]),
    { turn: 0, step: 1, tool: "propose_outfit", input: {}, output: { ok: false, errors: ["x"] } },
  ], [12]);
  const p = processMetrics(r);
  assert.equal(p.shown, 2);
  assert.equal(p.verified, 1); // order of ids doesn't matter
  assert.equal(p.rejected, 1);
  assert.equal(p.hitStepLimit, true);
});
