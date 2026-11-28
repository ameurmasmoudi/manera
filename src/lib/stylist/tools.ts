import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { getStore, imageUrl } from "@/lib/store";
import { embedText } from "@/lib/ai/embeddings";
import { searchReferences } from "@/lib/references/search";
import { itemName } from "@/lib/items";
import { SEASONS } from "@/lib/tag-schema";
import { validateOutfit } from "./validate";

/**
 * Stylist tools v1 (docs/agent-design.md, Q4).
 * Each tool = a description the model reads + an input schema + our code that runs it.
 */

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

export const proposeOutfitTool = tool({
  description:
    "Show one outfit to the user as a card with photos. Call once per outfit. " +
    "item_ids MUST come from the wardrobe list. If it returns an error, fix the outfit and call again.",
  inputSchema: z.object({
    title: z.string().describe("Short and specific, e.g. 'Tonal browns, relaxed'"),
    item_ids: z.array(z.string()).min(2).max(7),
    color_method: z.string().describe("tonal, monochrome, analogous, neutral + accent, complementary, split-complementary"),
    silhouette_method: z.string().describe("loose top + slim bottom, fitted top + wide bottom, relaxed all over, long layer over column"),
    reasoning: z.string().describe("One or two blunt lines on why it works. Mention styling tweaks (tuck, roll...)."),
    occasion: z.string().describe("What it's for, in a few words, e.g. 'dinner date, cold evening'"),
    missing: z.string().optional().describe("A piece the outfit lacks, if any"),
    workaround: z.string().optional().describe("How to manage without the missing piece"),
    stretch: z.boolean().optional().describe("True if this is the one bolder, outside-the-comfort-zone option"),
    replaces: z.string().optional().describe("outfit_id of an earlier outfit this edits (follow-up edits only)"),
  }),
  execute: async (input) => {
    const store = getStore();
    const items = await store.listItems();
    const errors = validateOutfit(input.item_ids, items);
    if (errors.length) return { ok: false as const, errors };

    const outfit = await store.createOutfit({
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

    const byId = new Map(items.map((i) => [i.id, i]));
    return {
      ok: true as const,
      outfit_id: outfit.id,
      title: outfit.title,
      method: outfit.method,
      reasoning: outfit.reasoning,
      missing: outfit.missing,
      workaround: outfit.workaround,
      stretch: outfit.stretch,
      replaces: outfit.replaces,
      // Everything the UI card needs, so it doesn't fetch anything else.
      items: input.item_ids.map((id) => {
        const item = byId.get(id)!;
        return { id, name: itemName(item.tags), category: item.tags.category, image: imageUrl(item.imageId) };
      }),
    };
  },
});

export const stylistTools = {
  search_references: searchReferencesTool,
  propose_outfit: proposeOutfitTool,
};
