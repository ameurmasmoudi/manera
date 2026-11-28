import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { visionModel } from "@/lib/ai/models";
import { COLOR_NAMES, SEASONS } from "@/lib/tag-schema";

/**
 * Reads a screenshot (Instagram, Pinterest, anything) and extracts the outfit(s) in it.
 * Same split as item tags: fixed fields for code (formality, seasons, colors),
 * free text for the LLM and embeddings (annotation, pieces).
 */
export const extractionSchema = z.object({
  outfits: z
    .array(
      z.object({
        who: z.string().describe("Which person, so the user can tell outfits apart: 'only person', 'person on the left'..."),
        annotation: z
          .string()
          .describe("Two or three sentences a stylist would write: the pieces, colors, silhouette and overall vibe."),
        pieces: z
          .array(
            z.object({
              category: z.enum(["top", "bottom", "outerwear", "shoes", "accessory", "full_body"]),
              description: z.string().describe("e.g. 'wide grey wool trousers, high rise'"),
            }),
          )
          .min(1),
        key_pieces: z
          .array(z.string())
          .max(5)
          .describe("The 2-5 pieces that define the look, short generic names: 'wide trousers', 'cream knit', 'suede loafers'."),
        formality: z.number().int().min(1).max(5).describe("1 gym/lounge, 2 casual, 3 smart casual, 4 business/cocktail, 5 formal"),
        seasons: z.array(z.enum(SEASONS)).min(1),
        vibe: z.array(z.string()).max(4).describe("Lowercase style words: minimal, workwear, streetwear, preppy, relaxed..."),
        colors: z.array(z.enum(COLOR_NAMES)).min(1).max(5),
      }),
    )
    .max(4)
    .describe("One entry per clearly visible outfit. Empty if the screenshot shows no outfit."),
});

export type ExtractedOutfit = z.infer<typeof extractionSchema>["outfits"][number];

const INSTRUCTIONS = `You extract outfits from screenshots the user saved as style inspiration.

Rules:
- Ignore app interface clutter: usernames, captions, likes, buttons, comments, watermarks.
- Describe only what people are wearing. Never describe faces, bodies, or identity.
- Extract each clearly visible full or near-full outfit separately (max 4). Skip people who are mostly cut off.
- Use generic garment names, never brand guesses.
- If there is no outfit (a meme, a product grid, text only), return an empty list.`;

export async function extractOutfits(image: Uint8Array, mediaType: string): Promise<ExtractedOutfit[]> {
  const { output } = await generateText({
    model: visionModel(),
    output: Output.object({ name: "screenshot_outfits", schema: extractionSchema }),
    instructions: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Extract the outfits from this screenshot." },
          { type: "file", mediaType, data: image },
        ],
      },
    ],
  });
  return output.outfits;
}

/** The text we embed for a reference. Mirrors itemEmbeddingText so both share one space. */
export function referenceEmbeddingText(o: Pick<ExtractedOutfit, "annotation" | "key_pieces" | "vibe">): string {
  return [o.key_pieces.join(", "), o.vibe.join(", "), o.annotation].filter(Boolean).join(". ");
}
