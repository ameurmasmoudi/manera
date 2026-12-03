/**
 * Offline evals: run the real stylist agent on a fixed test set and score it.
 *
 *   npm run eval                          all cases, with the LLM judge
 *   npm run eval -- --only=gym,rain       some cases
 *   npm run eval -- --no-judge            code checks only (fewer API calls)
 *   npm run eval -- --repeat=3            run each case 3 times (the agent isn't deterministic)
 *   npm run eval -- --label=new-prompt    name the run in the results file
 *
 * Each run is saved to evals/results/ and compared with the previous one.
 * Rule of thumb: keep a prompt/tool/model change only if the scores hold.
 */
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ModelMessage } from "ai";
import { setStore } from "@/lib/store";
import { createLocalStore } from "@/lib/store/local-store";
import { buildStylistContext } from "@/lib/stylist/context";
import { MAX_STEPS, stylistAgent } from "@/lib/stylist/agent";
import { evaluateOutfit } from "@/lib/stylist/evaluate";
import { embedText } from "@/lib/ai/embeddings";
import { itemEmbeddingText } from "@/lib/items";
import { referenceEmbeddingText } from "@/lib/references/extract";
import { checkExpectations, processMetrics, shownOutfits, type ExpectationResult, type RunRecord, type ToolCallRecord } from "@/lib/evals/score";
import { CASES, type EvalCase } from "./cases";
import { baseWorld, type World } from "./world";
import { judge, judgeModelId, type Judgement } from "./judge";

const ROOT = path.join(process.cwd(), "evals");
const BASE_DAY = "2026-11-29"; // fixed "today", so wears and seasons are the same on every run

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? "true"] as const;
}));
const only = args.get("only")?.split(",");
const repeat = Number(args.get("repeat") ?? 1);
const useJudge = !args.has("no-judge");
const delayMs = Number(args.get("delay") ?? 3) * 1000;
const label = args.get("label") ?? "";
const agentModelId = process.env.GEMINI_AGENT_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
  console.error("Missing GOOGLE_GENERATIVE_AI_API_KEY in .env.local");
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Free tier: Gemini can answer 429/503. Wait and retry instead of failing the whole run. */
async function withRetry<T>(what: string, fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n >= tries) throw e;
      console.log(`    ${what} failed (${(e as Error).message.slice(0, 80)}), retrying in ${15 * n}s`);
      await sleep(15_000 * n);
    }
  }
}

// ---------- embeddings, cached so repeated runs don't re-embed the same texts ----------
const cachePath = path.join(ROOT, ".cache", "embeddings.json");
const cache: Record<string, number[]> = JSON.parse(await readFile(cachePath, "utf8").catch(() => "{}"));
async function embedCached(text: string) {
  cache[text] ??= await withRetry("embedding", () => embedText(text));
  return cache[text];
}
async function withEmbeddings(world: World) {
  for (const i of world.items) i.embedding = await embedCached(itemEmbeddingText(i.tags, i.nickname));
  for (const r of world.references) r.embedding = await embedCached(referenceEmbeddingText({ annotation: r.annotation, key_pieces: r.keyPieces, vibe: r.vibe }));
  await mkdir(path.dirname(cachePath), { recursive: true });
  await writeFile(cachePath, JSON.stringify(cache));
}

// ---------- one case ----------
type CaseResult = {
  id: string;
  run: number;
  error?: string;
  expectations: ExpectationResult[];
  process: ReturnType<typeof processMetrics> | null;
  warningsLeft: number;
  judgement: Judgement | null;
  ms: number;
  tokens: number;
  transcript: { text: string; calls: { turn: number; step: number; tool: string; input: unknown; result: unknown; issues?: string[] }[] };
};

async function runCase(c: EvalCase, runNo: number): Promise<CaseResult> {
  const today = c.today ?? BASE_DAY;
  const world = baseWorld(today);
  c.setup?.(world);
  await withEmbeddings(world);

  const dir = await mkdtemp(path.join(tmpdir(), "manera-eval-"));
  await writeFile(path.join(dir, "db.json"), JSON.stringify(world));
  const store = createLocalStore(dir);
  setStore(store);
  const started = Date.now();
  const record: RunRecord = { calls: [], text: "", steps: [], maxSteps: MAX_STEPS };
  let tokens = 0;

  try {
    const messages: ModelMessage[] = [];
    for (const [turn, userText] of c.turns.entries()) {
      messages.push({ role: "user", content: userText });
      // Rebuilt every turn, like production: outfits from earlier turns are now "recent suggestions".
      const ctx = await buildStylistContext(new Date(`${today}T10:00:00Z`), { weather: c.weather });
      const result = await withRetry("agent", () => stylistAgent.generate({
        messages,
        options: { context: ctx.text, checks: { weather: ctx.weather, coldOffset: ctx.coldOffset, today: ctx.today } },
      }));
      result.steps.forEach((s, step) => {
        for (const call of s.toolCalls) {
          const res = s.toolResults.find((r) => r.toolCallId === call.toolCallId);
          record.calls.push({ turn, step, tool: call.toolName, input: call.input as ToolCallRecord["input"], output: res?.output as ToolCallRecord["output"] });
        }
      });
      record.steps.push(result.steps.length);
      record.text = result.text;
      tokens += result.totalUsage?.totalTokens ?? 0;
      messages.push(...result.response.messages);
    }

    // Quality proxy: playbook warnings still on the outfits that were finally shown.
    const items = await store.listItems();
    const lastTurn = c.turns.length - 1;
    const shown = shownOutfits(record).filter((o) => o.turn === lastTurn);
    const outfitsNow = await store.listOutfits(100);
    const warningsLeft = shown.reduce((sum, o) => {
      const call = record.calls.find((x) => x.tool === "propose_outfit" && x.output?.outfit_id === o.id)!;
      const method = call.output!.method as { color: string; silhouette: string };
      const e = evaluateOutfit({
        itemIds: o.itemIds, items, colorMethod: method.color, silhouetteMethod: method.silhouette, weather: c.weather,
        wears: world.wears, outfits: outfitsNow.filter((x) => x.id !== o.id), today, replaces: o.replaces ?? undefined,
      });
      return sum + e.issues.filter((i) => i.severity !== "note" && i.check !== "repeat").length;
    }, 0);

    const judgement = useJudge ? await withRetry("judge", () => judge(c, world, record)) : null;
    return {
      id: c.id, run: runNo, expectations: checkExpectations(c.expect, record, items), process: processMetrics(record),
      warningsLeft, judgement, ms: Date.now() - started, tokens,
      transcript: {
        text: record.text,
        calls: record.calls.map((x) => ({
          turn: x.turn, step: x.step, tool: x.tool, input: x.input,
          result: x.output?.verdict ?? x.output?.ok ?? null,
          // Why a check failed: lets you see whether the agent is fixing outfits or chasing labels.
          issues: (x.output?.issues as { severity: string; check: string; message: string }[] | undefined)?.filter((i) => i.severity !== "note").map((i) => `${i.severity} ${i.check}: ${i.message}`)
            ?? (x.output?.errors as string[] | undefined),
        })),
      },
    };
  } catch (e) {
    return {
      id: c.id, run: runNo, error: (e as Error).message.slice(0, 200), expectations: [], process: null, warningsLeft: 0,
      judgement: null, ms: Date.now() - started, tokens, transcript: { text: record.text, calls: [] },
    };
  } finally {
    setStore(null);
    await rm(dir, { recursive: true, force: true });
  }
}

// ---------- run everything ----------
const cases = CASES.filter((c) => !only || only.includes(c.id));
if (cases.length === 0) {
  console.error(`No case matches --only. Cases: ${CASES.map((c) => c.id).join(", ")}`);
  process.exit(1);
}
console.log(`\nManera evals · agent ${agentModelId}${useJudge ? ` · judge ${judgeModelId()}` : " · no judge"} · ${cases.length} cases × ${repeat}\n`);

const results: CaseResult[] = [];
for (const c of cases) {
  for (let r = 1; r <= repeat; r++) {
    process.stdout.write(`  ${c.id}${repeat > 1 ? ` #${r}` : ""} … `);
    const res = await runCase(c, r);
    results.push(res);
    if (res.error) {
      console.log(`ERROR ${res.error}`);
    } else {
      const failed = res.expectations.filter((e) => !e.pass);
      const p = res.process!;
      const j = res.judgement;
      console.log(
        `${failed.length ? "FAIL" : "pass"} · ${p.shown} outfits · ${p.steps} steps${p.hitStepLimit ? " (LIMIT)" : ""} · ` +
        `${p.verified}/${p.shown} verified · ${res.warningsLeft} warnings left` +
        (j ? ` · judge ${j.occasion.score}/${j.style.score}/${j.restraint.score}/${j.voice.score}${j.case ? ` case ${j.case.score}` : ""}` : "") +
        ` · ${(res.ms / 1000).toFixed(0)}s`,
      );
      for (const f of failed) console.log(`      ✗ ${f.name}: ${f.detail}`);
      if (j?.case && j.case.score <= 3) console.log(`      judge (case): ${j.case.reason}`);
    }
    await sleep(delayMs);
  }
}

// ---------- scorecard ----------
const ok = results.filter((r) => !r.error);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const exps = ok.flatMap((r) => r.expectations);
const judged = ok.filter((r) => r.judgement);
const shownTotal = ok.reduce((s, r) => s + r.process!.shown, 0);
const summary = {
  cases: results.length,
  errors: results.length - ok.length,
  casesPassed: ok.filter((r) => r.expectations.every((e) => e.pass)).length,
  checksPassed: exps.filter((e) => e.pass).length,
  checksTotal: exps.length,
  occasion: avg(judged.map((r) => r.judgement!.occasion.score)),
  style: avg(judged.map((r) => r.judgement!.style.score)),
  restraint: avg(judged.map((r) => r.judgement!.restraint.score)),
  voice: avg(judged.map((r) => r.judgement!.voice.score)),
  caseSpecific: avg(judged.filter((r) => r.judgement!.case).map((r) => r.judgement!.case!.score)),
  verifiedShare: shownTotal ? ok.reduce((s, r) => s + r.process!.verified, 0) / shownTotal : NaN,
  warningsLeftPerOutfit: shownTotal ? ok.reduce((s, r) => s + r.warningsLeft, 0) / shownTotal : NaN,
  rejectedProposals: ok.reduce((s, r) => s + r.process!.rejected, 0),
  avgSteps: avg(ok.map((r) => r.process!.steps)),
  hitStepLimit: ok.filter((r) => r.process!.hitStepLimit).length,
  avgSeconds: avg(ok.map((r) => r.ms / 1000)),
  totalTokens: ok.reduce((s, r) => s + r.tokens, 0),
};

const resultsDir = path.join(ROOT, "results");
await mkdir(resultsDir, { recursive: true });
// Compare only with the last run of the same cases: a subset vs the full set says nothing.
const caseKey = (ids: string[]) => [...new Set(ids)].sort().join(",");
let previousFile: string | undefined;
let previous: typeof summary | null = null;
for (const f of (await readdir(resultsDir)).filter((f) => f.endsWith(".json")).sort().reverse()) {
  const old = JSON.parse(await readFile(path.join(resultsDir, f), "utf8"));
  if (caseKey(old.results.map((r: CaseResult) => r.id)) === caseKey(results.map((r) => r.id))) {
    previousFile = f;
    previous = old.summary;
    break;
  }
}

const fmt = (v: number, digits = 1) => (Number.isNaN(v) ? "-" : v.toFixed(digits));
const delta = (key: keyof typeof summary, higherIsBetter = true, digits = 1) => {
  if (!previous || typeof previous[key] !== "number" || Number.isNaN(previous[key] as number) || Number.isNaN(summary[key] as number)) return "";
  const d = (summary[key] as number) - (previous[key] as number);
  if (Math.abs(d) < 10 ** -digits / 2) return "  (=)";
  const better = higherIsBetter ? d > 0 : d < 0;
  return `  (${d > 0 ? "+" : ""}${d.toFixed(digits)} ${better ? "better" : "worse"})`;
};

console.log(`
Scorecard${previousFile ? ` (vs ${previousFile})` : " (no earlier run of these cases to compare)"}
  cases passed        ${summary.casesPassed}/${summary.cases - summary.errors}${summary.errors ? `  (${summary.errors} errored)` : ""}${delta("casesPassed", true, 0)}
  checks passed       ${summary.checksPassed}/${summary.checksTotal}
  judge  occasion     ${fmt(summary.occasion)}/5${delta("occasion")}
         style        ${fmt(summary.style)}/5${delta("style")}
         restraint    ${fmt(summary.restraint)}/5${delta("restraint")}
         voice        ${fmt(summary.voice)}/5${delta("voice")}
         case-specific ${fmt(summary.caseSpecific)}/5${delta("caseSpecific")}
  verified before shown ${fmt(summary.verifiedShare * 100, 0)}%${delta("verifiedShare", true, 2)}
  warnings left / outfit ${fmt(summary.warningsLeftPerOutfit, 2)}${delta("warningsLeftPerOutfit", false, 2)}
  rejected proposals  ${summary.rejectedProposals}${delta("rejectedProposals", false, 0)}
  avg steps           ${fmt(summary.avgSteps)} (limit ${MAX_STEPS}, hit ${summary.hitStepLimit}×)${delta("avgSteps", false)}
  avg time            ${fmt(summary.avgSeconds, 0)}s · ${summary.totalTokens.toLocaleString()} tokens
`);

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const file = path.join(resultsDir, `${stamp}${label ? `-${label}` : ""}.json`);
await writeFile(file, JSON.stringify({ agentModel: agentModelId, judgeModel: useJudge ? judgeModelId() : null, label, summary, results }, null, 2));
console.log(`Saved ${path.relative(process.cwd(), file)}\n`);
process.exit(0);
