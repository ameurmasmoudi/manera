import "server-only";
import { getStore } from "@/lib/store";
import { toOutfitView, type OutfitView } from "@/lib/stylist/outfit-view";

export type HistoryOutfit = OutfitView & { created_at: string; worn_on: string[] };

export type History = {
  /** Newest day first; each day's outfits newest first. Day is YYYY-MM-DD (UTC). */
  days: { day: string; outfits: HistoryOutfit[] }[];
  /** Two health numbers for the stylist, over the last `last` outfits. */
  stats: { last: number; fromInspo: number; used: number; wearable: number; unrated: number };
};

/** Everything the History screen shows. Shared by the web page and GET /api/history. */
export async function getHistory(): Promise<History> {
  const store = getStore();
  const [outfits, items, wears] = await Promise.all([store.listOutfits(40), store.listItems(), store.listWears(200)]);

  // Edited outfits only show their latest version.
  const replaced = new Set(outfits.map((o) => o.replaces).filter(Boolean));
  const shown = outfits.filter((o) => !replaced.has(o.id));

  const byId = new Map(items.map((i) => [i.id, i]));
  const wornOn = new Map<string, string[]>();
  for (const w of wears) if (w.outfitId) wornOn.set(w.outfitId, [...(wornOn.get(w.outfitId) ?? []), w.wornOn]);

  const days = new Map<string, HistoryOutfit[]>();
  for (const o of shown) {
    const day = o.createdAt.slice(0, 10);
    const view = { ...toOutfitView(o, byId), created_at: o.createdAt, worn_on: wornOn.get(o.id) ?? [] };
    days.set(day, [...(days.get(day) ?? []), view]);
  }

  const last = shown.slice(0, 30);
  const used = new Set(last.flatMap((o) => o.itemIds).filter((id) => byId.get(id)?.tags.category !== "shoes"));
  return {
    days: [...days].map(([day, list]) => ({ day, outfits: list })),
    stats: {
      last: last.length,
      fromInspo: last.filter((o) => o.method.inspiredBy).length,
      used: used.size,
      wearable: items.filter((i) => i.status !== "retired" && i.tags.category !== "shoes").length,
      unrated: shown.filter((o) => !o.feedback).length,
    },
  };
}
