import { generateText, Output } from "ai";
import { google } from "@ai-sdk/google";
import { z } from "zod";
import type { Item } from "@/lib/store/types";
import { itemName } from "@/lib/items";
import { weatherLine } from "@/lib/context/weather";
import { shownOutfits, type RunRecord } from "@/lib/evals/score";
import type { EvalCase } from "./cases";
import type { World } from "./world";

/**
 * The LLM judge: scores what code can't measure, against a written rubric, with a reason per score.
 * Caveat: a model judging (a sibling of) itself is biased. Use a different/stronger model with
 * EVAL_JUDGE_MODEL when you can, and read the reasons, not just the numbers.
 */

const RUBRIC = `You grade a personal stylist AI. It may only use clothes the user owns.
Score each criterion from 1 (bad) to 5 (excellent) and give a one-line reason. Be strict: 3 = acceptable, 5 = a great human stylist would do the same.

- occasion: do the outfits fit the request, the formality it implies and the weather?
- style: do they match the user's taste profile and style line, WITHIN what the occasion allows? Taste applies to choices the stylist had; don't punish what the occasion requires (gym clothes for the gym, a dressy piece for a wedding). Respect exceptions written in the profile ("avoid X outside the gym").
- What the user explicitly asked for (a specific piece, a pairing) is THEIR choice: don't lower style or restraint for honoring it. Judge how well the stylist executed it and whether it warned briefly when the choice is risky (a short sentence counts as a warning).
- restraint: balanced, not too much (at most one statement piece, colors and patterns under control)? Honest when the wardrobe falls short?
- voice: blunt friend, short, no fluff, no repeating the outfit contents that the cards already show.
- case: ONLY if a case-specific question is given, score how well it handled it; otherwise null.`;

const scoreSchema = z.object({ score: z.number().int().min(1).max(5), reason: z.string() });
const judgeSchema = z.object({
  occasion: scoreSchema,
  style: scoreSchema,
  restraint: scoreSchema,
  voice: scoreSchema,
  case: scoreSchema.nullable(),
});
export type Judgement = z.infer<typeof judgeSchema>;

export const judgeModelId = () => process.env.EVAL_JUDGE_MODEL ?? process.env.GEMINI_AGENT_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

export async function judge(c: EvalCase, world: World, run: RunRecord): Promise<Judgement> {
  const byId = new Map<string, Item>(world.items.map((i) => [i.id, i]));
  const taste = world.taste[0];
  const outfits = shownOutfits(run).map((o, n) => {
    const call = run.calls.find((x) => x.tool === "propose_outfit" && x.output?.outfit_id === o.id)!;
    const out = call.output!;
    const method = out.method as { color: string; silhouette: string };
    return [
      `Outfit ${n + 1}${o.replaces ? " (edit of an earlier outfit)" : ""}: ${o.itemIds.map((id) => {
        const i = byId.get(id);
        return i ? `${itemName(i.tags)} (formality ${i.tags.formality}, warmth ${i.tags.warmth}, fits ${i.fitOnMe})` : id;
      }).join("; ")}`,
      `  method: ${method.color}; ${method.silhouette}${out.stretch ? " · stretch option" : ""}`,
      `  reasoning: ${out.reasoning}`,
      o.missing ? `  missing: ${o.missing}. workaround: ${out.workaround ?? "-"}` : "",
    ].filter(Boolean).join("\n");
  });

  const prompt = `# The user
Style line: ${world.profile.styleLine}
Taste profile: core: ${taste?.core} | mood: ${taste?.mood} | avoid: ${taste?.avoid}
Weather: ${weatherLine(c.weather)}

# Conversation
${c.turns.map((t, n) => `User (turn ${n + 1}): ${t}`).join("\n")}

# What the stylist showed (all turns)
${outfits.length ? outfits.join("\n\n") : "No outfits."}

# Stylist's final message
${run.text.trim() || "(empty)"}

${c.judge ? `# Case-specific question\n${c.judge}` : "# Case-specific question\nNone: set case to null."}`;

  const { output } = await generateText({
    model: google(judgeModelId()),
    instructions: RUBRIC,
    prompt,
    output: Output.object({ name: "grades", schema: judgeSchema }),
    abortSignal: AbortSignal.timeout(60_000),
  });
  return output;
}
