import { z } from "zod";
import { getStore, ITEM_STATUSES } from "@/lib/store";
import { FIT_ON_ME, storedTagsSchema } from "@/lib/tag-schema";
import { itemEmbeddingText } from "@/lib/items";
import { embedText } from "@/lib/ai/embeddings";
import { errorResponse, withoutEmbedding } from "@/lib/api";

const patchSchema = z.object({
  status: z.enum(ITEM_STATUSES).optional(),
  fitOnMe: z.enum(FIT_ON_ME).optional(),
  tags: storedTagsSchema.optional(),
  // Optional: empty means no nickname.
  nickname: z.string().trim().max(60).nullable().optional().transform((v) => (v === undefined ? undefined : v || null)),
});

export async function GET(_req: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  const item = await getStore().getItem(id);
  return item ? Response.json({ item: withoutEmbedding(item) }) : Response.json({ error: "Not found." }, { status: 404 });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Invalid update." }, { status: 400 });

  try {
    const patch: Parameters<ReturnType<typeof getStore>["updateItem"]>[1] = { ...parsed.data };
    if (patch.nickname === undefined) delete patch.nickname;
    // Edited tags or nickname change what the item "means", so its embedding is refreshed.
    if (parsed.data.tags || parsed.data.nickname !== undefined) {
      try {
        const current = await getStore().getItem(id);
        if (!current) return Response.json({ error: "Not found." }, { status: 404 });
        const nickname = parsed.data.nickname !== undefined ? parsed.data.nickname : current.nickname;
        patch.embedding = await embedText(itemEmbeddingText(parsed.data.tags ?? current.tags, nickname));
      } catch (e) {
        console.warn("Embedding not refreshed:", e);
      }
    }
    const item = await getStore().updateItem(id, patch);
    return item ? Response.json({ item: withoutEmbedding(item) }) : Response.json({ error: "Not found." }, { status: 404 });
  } catch (error) {
    return errorResponse(error, "Updating the item failed.");
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  const store = getStore();
  const item = await store.getItem(id);
  if (!item) return Response.json({ error: "Not found." }, { status: 404 });
  await store.deleteItem(id);
  await store.deleteImage(item.imageId);
  return Response.json({ ok: true });
}
