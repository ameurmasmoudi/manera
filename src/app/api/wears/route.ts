import { z } from "zod";
import { after } from "next/server";
import { getStore } from "@/lib/store";
import { maybeUpdateTaste } from "@/lib/taste/update";
import { isoDate, suggestLaundry } from "@/lib/feedback";
import { itemName } from "@/lib/items";

const bodySchema = z.object({
  outfitId: z.string(),
  // The browser sends its local date: the server's clock may already be on another day.
  wornOn: isoDate,
});

/** "Wearing this": logs the outfit as worn and returns the pieces to suggest for the laundry. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  const store = getStore();
  const outfit = await store.getOutfit(parsed.data.outfitId);
  if (!outfit) return Response.json({ error: "Outfit not found." }, { status: 404 });

  // Every signal may trigger a taste update; after() runs it once the response is sent.
  after(maybeUpdateTaste);
  const wear = await store.logWear({ wornOn: parsed.data.wornOn, outfitId: outfit.id, itemIds: outfit.itemIds });
  const byId = new Map((await store.listItems()).map((i) => [i.id, i]));
  const laundry = outfit.itemIds.flatMap((id) => {
    const item = byId.get(id);
    return item && item.status === "available" ? [{ id, name: itemName(item.tags), suggested: suggestLaundry(item) }] : [];
  });
  return Response.json({ wear, laundry }, { status: 201 });
}
