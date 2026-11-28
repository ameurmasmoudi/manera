import type { Item } from "@/lib/store/types";
import { itemName } from "@/lib/items";

/**
 * Checks code can do for sure before an outfit reaches the user.
 * (The full playbook checks come later as evaluate_outfit, build step 7.)
 * "If code can enforce it, don't ask the LLM to remember it."
 */
export function validateOutfit(itemIds: string[], items: Item[]): string[] {
  const errors: string[] = [];
  const byId = new Map(items.map((i) => [i.id, i]));

  if (new Set(itemIds).size !== itemIds.length) errors.push("The same item is listed twice.");

  const found: Item[] = [];
  for (const id of itemIds) {
    const item = byId.get(id);
    if (!item) errors.push(`Unknown item id "${id}". Use only ids from the wardrobe list.`);
    else if (item.status !== "available") errors.push(`${itemName(item.tags)} (${id}) is ${item.status}, not available.`);
    else found.push(item);
  }
  if (errors.length) return errors;

  const count = (c: string) => found.filter((i) => i.tags.category === c).length;
  const hasFullBody = count("full_body") > 0;
  if (!hasFullBody && count("top") === 0) errors.push("The outfit has no top.");
  if (!hasFullBody && count("bottom") === 0) errors.push("The outfit has no bottom.");
  if (count("bottom") > 1) errors.push("The outfit has more than one bottom.");
  if (count("shoes") > 1) errors.push("The outfit has more than one pair of shoes.");
  return errors;
}
