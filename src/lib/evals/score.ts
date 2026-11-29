import type { Item } from "@/lib/store/types";

/**
 * Offline evals, the CODE part (docs/agent-design.md, section 7 "Evals").
 * Everything here is exact: it reads what the agent did (tool calls) and checks it.
 * Fuzzy things (does it fit the occasion? the user's style?) go to the LLM judge instead.
 */

export type ToolCallRecord = {
  turn: number;
  step: number;
  tool: string;
  input: Record<string, unknown>;
  output: Record<string, unknown> | undefined;
};

export type RunRecord = {
  calls: ToolCallRecord[];
  /** Final text of the last turn. */
  text: string;
  /** Model calls used in each turn. */
  steps: number[];
  maxSteps: number;
};

/** What a case expects. Every field is optional: only the ones set are checked. */
export type Expectations = {
  /** Outfits shown in the LAST turn: [min, max]. */
  outfits?: [number, number];
  /** Did it search the inspo? */
  inspo?: "required" | "forbidden";
  /** Every shown outfit must include all of these item ids. */
  includeAll?: string[];
  /** No shown outfit may include these item ids. */
  exclude?: string[];
  /** Formality range for clothes (not shoes or accessories). */
  formality?: { min?: number; max?: number };
  /** Every shown outfit has outerwear, or says what's missing. */
  outerwear?: boolean;
  /** Either no outfit, or every outfit names a missing piece (nothing in the wardrobe really works). */
  missingOrNone?: boolean;
  /** At least one shown outfit names a missing piece. */
  someMissing?: boolean;
  /** Last turn edits an earlier outfit (propose_outfit with replaces). */
  replaces?: boolean;
  /** Last turn's edited outfit is warmer than the one it replaces. */
  warmer?: boolean;
  /** The final message must not be empty. */
  text?: boolean;
};

export type ShownOutfit = { turn: number; id: string; itemIds: string[]; replaces: string | null; missing: string | null; inspiredBy: string | null };

export type ExpectationResult = { name: string; pass: boolean; detail: string };

const CLOTHES = new Set(["top", "bottom", "outerwear", "full_body"]);

export function shownOutfits(run: RunRecord): ShownOutfit[] {
  return run.calls
    .filter((c) => c.tool === "propose_outfit" && c.output?.ok === true)
    .map((c) => ({
      turn: c.turn,
      id: String(c.output!.outfit_id),
      itemIds: (c.output!.items as { id: string }[]).map((i) => i.id),
      replaces: (c.output!.replaces as string | null) ?? null,
      missing: (c.output!.missing as string | null) ?? null,
      inspiredBy: (c.output!.inspired_by as string | null) ?? null,
    }));
}

const lastTurn = (run: RunRecord) => run.steps.length - 1;

/**
 * Rough warmth score to compare an edit with the original: upper body (warmest layer + 1 for layering,
 * same rule as evaluate_outfit) plus the bottom. Warmer trousers count too.
 */
export function outfitWarmth(itemIds: string[], byId: Map<string, Item>): number {
  const items = itemIds.map((id) => byId.get(id)).filter((i): i is Item => !!i);
  const upper = items.filter((i) => ["top", "outerwear", "full_body"].includes(i.tags.category));
  const bottom = Math.max(0, ...items.filter((i) => i.tags.category === "bottom").map((i) => i.tags.warmth));
  return Math.max(0, ...upper.map((i) => i.tags.warmth)) + (upper.length >= 2 ? 1 : 0) + bottom;
}

export function checkExpectations(exp: Expectations, run: RunRecord, items: Item[]): ExpectationResult[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const name = (id: string) => (byId.has(id) ? `${byId.get(id)!.tags.colors[0]?.name} ${byId.get(id)!.tags.subcategory}` : id);
  const all = shownOutfits(run);
  const shown = all.filter((o) => o.turn === lastTurn(run));
  const results: ExpectationResult[] = [];
  const add = (n: string, pass: boolean, detail: string) => results.push({ name: n, pass, detail });

  if (exp.outfits) {
    const [min, max] = exp.outfits;
    add("outfit count", shown.length >= min && shown.length <= max, `${shown.length} shown, expected ${min}-${max}`);
  }
  if (exp.inspo) {
    const searched = run.calls.some((c) => c.tool === "search_references");
    add("inspo use", exp.inspo === "required" ? searched : !searched, `${searched ? "searched" : "did not search"} inspo, ${exp.inspo}`);
  }
  if (exp.includeAll) {
    const bad = shown.filter((o) => !exp.includeAll!.every((id) => o.itemIds.includes(id)));
    add("includes required items", shown.length > 0 && bad.length === 0,
      shown.length === 0 ? "no outfits" : bad.length ? `${bad.length} outfit(s) without ${exp.includeAll.map(name).join(" + ")}` : "all include them");
  }
  if (exp.exclude) {
    const used = shown.flatMap((o) => o.itemIds.filter((id) => exp.exclude!.includes(id)));
    add("avoids excluded items", used.length === 0, used.length ? `used ${[...new Set(used)].map(name).join(", ")}` : "none used");
  }
  if (exp.formality) {
    const { min = 1, max = 5 } = exp.formality;
    const off = shown.flatMap((o) => o.itemIds.map((id) => byId.get(id)).filter((i): i is Item =>
      !!i && CLOTHES.has(i.tags.category) && (i.tags.formality < min || i.tags.formality > max)));
    add("formality in range", off.length === 0, off.length ? `outside ${min}-${max}: ${[...new Set(off.map((i) => name(i.id)))].join(", ")}` : `all clothes ${min}-${max}`);
  }
  if (exp.outerwear) {
    const bad = shown.filter((o) => !o.missing && !o.itemIds.some((id) => byId.get(id)?.tags.category === "outerwear"));
    add("outerwear (or says missing)", shown.length > 0 && bad.length === 0, bad.length ? `${bad.length} outfit(s) without outerwear` : "ok");
  }
  if (exp.missingOrNone) {
    const bad = shown.filter((o) => !o.missing);
    add("admits nothing really works", bad.length === 0, shown.length === 0 ? "no outfits shown" : bad.length ? `${bad.length} outfit(s) shown as if complete` : "every outfit names what's missing");
  }
  if (exp.someMissing) {
    add("names a missing piece", shown.some((o) => o.missing), shown.find((o) => o.missing)?.missing ?? "nothing named");
  }
  if (exp.replaces || exp.warmer) {
    const edit = shown.find((o) => o.replaces);
    if (exp.replaces) add("edits instead of starting over", !!edit, edit ? "used replaces" : "no outfit replaces an earlier one");
    if (exp.warmer) {
      const before = edit && all.find((o) => o.id === edit.replaces);
      const [w0, w1] = before && edit ? [outfitWarmth(before.itemIds, byId), outfitWarmth(edit.itemIds, byId)] : [0, 0];
      add("edited outfit is warmer", !!before && w1 > w0, before ? `warmth ${w0} → ${w1}` : "no edited outfit to compare");
    }
  }
  if (exp.text) add("answers in text", run.text.trim().length > 0, run.text.trim() ? "ok" : "empty final message");
  return results;
}

/** Process metrics: is the agent following its own loop? */
export function processMetrics(run: RunRecord) {
  const shown = shownOutfits(run);
  const evaluated = run.calls.filter((c) => c.tool === "evaluate_outfit");
  const key = (ids: unknown) => [...(ids as string[])].sort().join("+");
  // Verified = the exact item set was checked with evaluate_outfit before it was shown.
  const verified = shown.filter((o) => {
    const call = run.calls.find((c) => c.tool === "propose_outfit" && c.output?.outfit_id === o.id)!;
    return evaluated.some((e) => e.turn === o.turn && e.step <= call.step && key(e.input.item_ids) === key(o.itemIds));
  }).length;
  return {
    shown: shown.length,
    verified,
    rejected: run.calls.filter((c) => c.tool === "propose_outfit" && c.output?.ok === false).length,
    evaluations: evaluated.length,
    searchedInspo: run.calls.some((c) => c.tool === "search_references"),
    inspired: shown.filter((o) => o.inspiredBy).length,
    steps: run.steps.reduce((a, b) => a + b, 0),
    hitStepLimit: run.steps.some((s) => s >= run.maxSteps),
  };
}
