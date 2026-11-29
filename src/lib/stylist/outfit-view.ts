import "server-only";
import { imageUrl, type Item, type OutfitFeedback, type SuggestedOutfit } from "@/lib/store";
import { itemName } from "@/lib/items";

/** Everything an outfit card needs, so the browser doesn't fetch anything else. */
export type OutfitView = {
  outfit_id: string;
  title: string;
  method: { color: string; silhouette: string };
  reasoning: string;
  missing: string | null;
  workaround: string | null;
  stretch: boolean;
  replaces: string | null;
  /** Reference id when a saved inspo shaped this outfit. */
  inspired_by: string | null;
  feedback: OutfitFeedback | null;
  items: { id: string; name: string; category: string; image: string }[];
};

/** Items deleted since the outfit was suggested are left out. */
export function toOutfitView(outfit: SuggestedOutfit, byId: Map<string, Item>): OutfitView {
  return {
    outfit_id: outfit.id,
    title: outfit.title,
    method: { color: outfit.method.color, silhouette: outfit.method.silhouette },
    reasoning: outfit.reasoning,
    missing: outfit.missing,
    workaround: outfit.workaround,
    stretch: outfit.stretch,
    replaces: outfit.replaces,
    inspired_by: outfit.method.inspiredBy ?? null,
    feedback: outfit.feedback,
    items: outfit.itemIds.flatMap((id) => {
      const item = byId.get(id);
      return item ? [{ id, name: itemName(item.tags), category: item.tags.category, image: imageUrl(item.imageId) }] : [];
    }),
  };
}
