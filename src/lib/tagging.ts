import "server-only";
import { generateText, Output } from "ai";
import { google } from "@ai-sdk/google";
import { itemTagsSchema, NEUTRAL_COLORS, type ItemTags, type TaggedItem } from "./tag-schema";

// Pick a model your Gemini free tier allows (check aistudio.google.com).
// Flash models are fast, cheap and good enough for tagging.
const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";

const INSTRUCTIONS = `You are tagging one clothing item for a personal wardrobe app.

Rules:
- Tag only the garment. Ignore the background, hangers, hands, and any other objects.
- If several garments are visible, tag the most prominent one.
- Colors: sample the fabric itself, not shadows or highlights. Use the closest name from the allowed list.
- Judge "cut" from the garment's shape. "fit_on_me_guess" is only a guess; the user will confirm it.
- Be specific in the description (fabric feel, fading, structure), but never guess brands.
- If something is genuinely unclear from the photo, still choose the best value and list the field in uncertain_fields.`;

export async function tagItem(image: Uint8Array, mediaType: string): Promise<TaggedItem> {
  const { output } = await generateText({
    model: google(MODEL),
    output: Output.object({ name: "item_tags", schema: itemTagsSchema }),
    system: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Tag this item." },
          { type: "file", mediaType, data: image },
        ],
      },
    ],
  });

  return normalize(output);
}

/**
 * Code fixes what code can be sure about, instead of trusting the model:
 * - hex values are cleaned up,
 * - pattern scale/intensity are forced to "none" when there is no pattern,
 * - attribute pairs become a plain object (stored as JSONB later).
 */
function normalize(tags: ItemTags): TaggedItem {
  const noPattern = tags.pattern === "none";
  return {
    ...tags,
    colors: tags.colors.map((c) => ({ ...c, hex: cleanHex(c.hex) })),
    pattern_scale: noPattern ? "none" : tags.pattern_scale,
    pattern_intensity: noPattern ? "none" : tags.pattern_intensity,
    attributes: Object.fromEntries(
      tags.attributes.map((a) => [a.name.trim().toLowerCase().replace(/\s+/g, "_"), a.value.trim()]),
    ),
  };
}

function cleanHex(hex: string): string {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  return m ? `#${m[1].toLowerCase()}` : "#000000";
}

export function isNeutral(colorName: string): boolean {
  return NEUTRAL_COLORS.includes(colorName);
}
