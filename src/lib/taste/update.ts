import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { getStore, type TasteVersion } from "@/lib/store";
import { agentModel, MissingKeyError } from "@/lib/ai/models";
import { buildEvidence, describeVersion, shouldUpdate } from "./evidence";

/**
 * The AI half of the taste profile (build step 8): code hands over counted evidence,
 * the model writes core / mood / avoid in stylist language.
 *
 * It UPDATES the current profile rather than rewriting it, so one bad week can't erase a style.
 */

const TASTE_INSTRUCTIONS = `You keep a personal stylist's notes on one person's taste in clothes.
Update their taste profile from the evidence. The evidence is counted by code: trust the numbers, don't recount.

Write three parts:
- core: their lasting taste (colors, silhouettes, textures, formality, vibe). Change it ONLY when a pattern is consistent (3+ signals pointing the same way). Keep what is still true. It should read the same next month.
- mood: what their recent signals ("New since the last update") lean toward right now. This part can change freely.
- avoid: concrete things that keep getting rejected (bad ratings, repeated chips), e.g. "all-neutral outfits with no texture". Not general fashion advice.

Rules:
- Every statement must come from the evidence or their own words. Never invent preferences. Little evidence → write less, and say it's an early read.
- Their own edits (if any) are true: keep their meaning, you may add to them, never contradict them.
- Build on the style line, don't just repeat it.
- Short and concrete, stylist language, plain text: 1 to 4 short sentences per part. No emoji, no lists of items by id.
- Talk about clothes, not the app: never say "tags", "chips", "signals", "ratings data" or "evidence" in core, mood or avoid.
- summary: one line saying what changed and why, citing the evidence (e.g. "Added texture to core: 4 good ratings on knit + corduroy").`;

const tasteOutput = z.object({
  core: z.string().max(700),
  mood: z.string().max(500),
  avoid: z.string().max(500),
  summary: z.string().max(240),
});

export type UpdateResult =
  | { updated: true; version: TasteVersion }
  | { updated: false; reason: string };

// One update at a time per server instance: two quick ratings must not start two AI calls.
let running: Promise<UpdateResult> | null = null;

export function updateTaste(options: { force?: boolean } = {}): Promise<UpdateResult> {
  running ??= runUpdate(options).finally(() => { running = null; });
  return running;
}

async function runUpdate({ force = false }: { force?: boolean }): Promise<UpdateResult> {
  const store = getStore();
  const versions = await store.listTasteVersions(20);
  const lastAi = versions.find((v) => v.source === "ai");
  const pending = await store.countSignalsSince(lastAi?.createdAt ?? null);

  if (pending === 0) return { updated: false, reason: "Nothing new to learn from since the last update." };
  if (!force && !shouldUpdate(pending, !!lastAi)) return { updated: false, reason: `${pending} new signals, waiting for more.` };

  const [profile, items, outfits, wears, references] = await Promise.all([
    store.getProfile(), store.listItems(), store.listOutfits(300), store.listWears(300), store.listReferences(),
  ]);
  const current = versions[0];
  // The user's latest deliberate choice: an edit, or rolling back to an older version.
  const userChoice = versions.find((v) => v.source !== "ai");

  const prompt = [
    `# Current profile\n${describeVersion(current)}`,
    userChoice ? `# Their own edits (true, keep them)\n${describeVersion(userChoice)}` : "",
    buildEvidence({ profile, items, outfits, wears, references, since: lastAi?.createdAt ?? null }),
  ].filter(Boolean).join("\n\n");

  const { output } = await generateText({
    model: agentModel(),
    instructions: TASTE_INSTRUCTIONS,
    prompt,
    output: Output.object({ name: "taste_profile", schema: tasteOutput }),
    // Background job: give up rather than hang when Gemini is overloaded. The next signal retries.
    abortSignal: AbortSignal.timeout(45_000),
  });

  const version = await store.saveTasteVersion({ source: "ai", ...output });
  return { updated: true, version };
}

/**
 * Called after a rating, a wear or a saved reference (inside `after()`, so the user never waits).
 * Never throws: a failed update just waits for the next signal.
 */
export async function maybeUpdateTaste(): Promise<void> {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) return;
  try {
    const result = await updateTaste();
    if (result.updated) console.log("Taste profile updated:", result.version.summary);
  } catch (e) {
    if (!(e instanceof MissingKeyError)) console.warn("Taste profile update failed:", e);
  }
}
