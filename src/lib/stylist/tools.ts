import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { FEEDBACK_CHIPS, getStore, RATINGS } from "@/lib/store";
import { embedText } from "@/lib/ai/embeddings";
import { searchReferences } from "@/lib/references/search";
import { SEASONS } from "@/lib/tag-schema";
import { evaluateOutfit } from "./evaluate";
import { toOutfitView } from "./outfit-view";

/**
 * Stylist tools (docs/agent-design.md, Q4).
 * Each tool = a description the model reads + an input schema + our code that runs it.
 */

/** Server data the outfit checks need, passed as toolsContext (never shown to the model). */
export const checksContextSchema = z.object({
  weather: z.object({
    summary: z.string(), nowC: z.number(), minC: z.number(), maxC: z.number(), rainChance: z.number(),
  }).nullable(),
  today: z.string(),
});

const COLOR_METHOD = z.string().describe("tonal, monochrome, analogous, neutral + accent, complementary, split-complementary");
const SILHOUETTE_METHOD = z.string().describe("loose top + slim bottom, fitted top + wide bottom, relaxed all over, long layer over column");

async function runChecks(
  input: { item_ids: string[]; color_method: string; silhouette_method: string; formality_min?: number; formality_max?: number; replaces?: string },
  context: z.infer<typeof checksContextSchema>,
) {
  const store = getStore();
  const [items, wears, outfits] = await Promise.all([store.listItems(), store.listWears(30), store.listOutfits(60)]);
  const evaluation = evaluateOutfit({
    itemIds: input.item_ids,
    items,
    colorMethod: input.color_method,
    silhouetteMethod: input.silhouette_method,
    formality: input.formality_min || input.formality_max
      ? { min: input.formality_min ?? 1, max: input.formality_max ?? 5 }
      : undefined,
    weather: context.weather,
    wears,
    outfits,
    today: context.today,
    replaces: input.replaces,
  });
  return { evaluation, items };
}

export const searchReferencesTool = tool({
  description:
    "Search the user's saved style references (outfits they screenshotted because they liked them). " +
    "Use a natural-language query for the vibe, filters for exact constraints, or similar_to_item to find looks built around a wardrobe item. " +
    "Returns short annotations with a match_score (higher is closer).",
  inputSchema: z.object({
    query: z.string().optional().describe("e.g. 'relaxed smart casual, earth tones, layered'"),
    similar_to_item: z.string().optional().describe("A wardrobe item id: find references featuring something like it."),
    season: z.enum(SEASONS).optional(),
    formality_min: z.number().int().min(1).max(5).optional(),
    formality_max: z.number().int().min(1).max(5).optional(),
    vibe: z.array(z.string()).optional().describe("Lowercase style words, matches any."),
    limit: z.number().int().min(1).max(15).optional().describe("Default 8."),
  }),
  execute: async (input) => {
    const store = getStore();
    const refs = await store.listReferences();

    let queryVector: number[] | null = null;
    if (input.similar_to_item) {
      const item = await store.getItem(input.similar_to_item);
      if (!item) return { results: [], hint: `Unknown item id "${input.similar_to_item}".` };
      queryVector = item.embedding;
      if (!queryVector) return { results: [], hint: "That item has no embedding yet. Use a text query instead." };
    } else if (input.query && refs.length > 0) {
      queryVector = await embedText(input.query);
    }

    const formality =
      input.formality_min || input.formality_max
        ? { min: input.formality_min ?? 1, max: input.formality_max ?? 5 }
        : undefined;
    return searchReferences(refs, { queryVector, season: input.season, formality, vibe: input.vibe, limit: input.limit });
  },
});

export const evaluateOutfitTool = tool({
  description:
    "Check a draft outfit against the style playbook before showing it: color method, color count, formality, " +
    "patterns, texture, silhouette (using how each item fits the user), weather, recent wears and past ratings, shoes. " +
    "Call it for every outfit before propose_outfit, and again after changing an outfit. " +
    "verdict 'fix' = must change. 'warn' = fix it, or keep it on purpose and say why in the reasoning. 'note' = optional.",
  inputSchema: z.object({
    item_ids: z.array(z.string()).min(2).max(7),
    color_method: COLOR_METHOD,
    silhouette_method: SILHOUETTE_METHOD,
    formality_min: z.number().int().min(1).max(5).optional().describe("Occasion's formality range, if the request implies one"),
    formality_max: z.number().int().min(1).max(5).optional(),
    replaces: z.string().optional().describe("outfit_id this edits, for follow-up edits"),
  }),
  contextSchema: checksContextSchema,
  execute: async (input, { context }) => (await runChecks(input, context)).evaluation,
});

export const proposeOutfitTool = tool({
  description:
    "Show one outfit to the user as a card with photos. Call once per outfit. " +
    "item_ids MUST come from the wardrobe list. If it returns an error, fix the outfit and call again.",
  inputSchema: z.object({
    title: z.string().describe("Short and specific, e.g. 'Tonal browns, relaxed'"),
    item_ids: z.array(z.string()).min(2).max(7),
    color_method: COLOR_METHOD,
    silhouette_method: SILHOUETTE_METHOD,
    reasoning: z.string().describe("One or two blunt lines on why it works. Mention styling tweaks (tuck, roll...)."),
    occasion: z.string().describe("What it's for, in a few words, e.g. 'dinner date, cold evening'"),
    missing: z.string().optional().describe("A piece the outfit lacks, if any"),
    workaround: z.string().optional().describe("How to manage without the missing piece"),
    stretch: z.boolean().optional().describe("True if this is the one bolder, outside-the-comfort-zone option"),
    replaces: z.string().optional().describe("outfit_id of an earlier outfit this edits (follow-up edits only)"),
  }),
  contextSchema: checksContextSchema,
  execute: async (input, { context }) => {
    // Code enforces the must-fix problems even if the agent skipped evaluate_outfit.
    // Warnings stay advice: the agent may keep a deliberate choice.
    const { evaluation, items } = await runChecks(input, context);
    const errors = evaluation.issues.filter((i) => i.severity === "fix").map((i) => i.message);
    if (errors.length) return { ok: false as const, errors };

    const outfit = await getStore().createOutfit({
      request: input.occasion,
      title: input.title,
      itemIds: input.item_ids,
      method: { color: input.color_method, silhouette: input.silhouette_method },
      reasoning: input.reasoning,
      missing: input.missing ?? null,
      workaround: input.workaround ?? null,
      stretch: input.stretch ?? false,
      replaces: input.replaces ?? null,
    });

    return { ok: true as const, ...toOutfitView(outfit, new Map(items.map((i) => [i.id, i]))) };
  },
});

/**
 * The agent's only write: feedback the user just gave in words ("love option 3", "too stiff").
 * Same storage as the rating buttons on the cards, so both feed the taste profile.
 */
export const recordFeedbackTool = tool({
  description:
    "Save the user's reaction to an outfit you showed: good, bad, or nuance (mixed). " +
    "Call it only when the user clearly reacts to a specific outfit. Use the outfit_id from propose_outfit. " +
    "Pick chips that match what they said; put their own words in note.",
  inputSchema: z.object({
    outfit_id: z.string(),
    rating: z.enum(RATINGS),
    chips: z.array(z.enum(FEEDBACK_CHIPS)).optional(),
    note: z.string().max(500).optional().describe("Short paraphrase of what they said"),
  }),
  execute: async ({ outfit_id, rating, chips, note }) => {
    const outfit = await getStore().rateOutfit(outfit_id, { rating, chips: chips ?? [], note: note ?? "" });
    if (!outfit) return { ok: false as const, error: `Unknown outfit_id "${outfit_id}".` };
    return { ok: true as const, outfit_id, feedback: outfit.feedback! };
  },
});

export const stylistTools = {
  search_references: searchReferencesTool,
  evaluate_outfit: evaluateOutfitTool,
  propose_outfit: proposeOutfitTool,
  record_feedback: recordFeedbackTool,
};
