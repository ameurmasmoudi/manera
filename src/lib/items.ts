import { NEUTRAL_COLORS, type TaggedItem } from "@/lib/tag-schema";
import type { Item } from "@/lib/store/types";

/** Short human name: "navy overshirt". */
export function itemName(tags: Pick<TaggedItem, "colors" | "subcategory">): string {
  const color = tags.colors[0]?.name;
  return [color, tags.subcategory].filter(Boolean).join(" ");
}

export function isNeutral(colorName: string): boolean {
  return NEUTRAL_COLORS.includes(colorName);
}

/** The text we embed for an item. Same style as reference annotations, so they share a space. */
export function itemEmbeddingText(tags: TaggedItem, nickname?: string | null): string {
  return [
    itemName(tags),
    nickname ? `the user calls it "${nickname}"` : "",
    `${tags.cut} cut, ${tags.material}, ${tags.texture} ${tags.finish}`,
    tags.pattern !== "none" ? `${tags.pattern_scale} ${tags.pattern}` : "solid",
    tags.style_tags.join(", "),
    tags.description,
  ].filter(Boolean).join(". ");
}

/**
 * One compact line per item for the agent's context.
 * ~40 tokens per item: the whole pool stays small even with 100+ items.
 */
export function compactItemLine(item: Item): string {
  const t = item.tags;
  const colors = t.colors.map((c) => `${c.name} ${c.hex}`).join(" + ");
  const pattern = t.pattern === "none" ? "solid" : `${t.pattern_scale} ${t.pattern_intensity} ${t.pattern}`;
  return [
    item.id,
    `${t.category}/${t.subcategory}${item.nickname ? ` "${item.nickname}"` : ""}`,
    colors,
    `cut ${t.cut}, fits me ${item.fitOnMe}, length ${t.length}`,
    `formality ${t.formality}, warmth ${t.warmth}`,
    `${pattern}, ${t.material}, ${t.texture} ${t.finish}, weight ${t.visual_weight}`,
    t.description,
  ].join(" | ");
}
