import { z } from "zod";
import { getStore } from "@/lib/store";
import { FIT_ON_ME, storedTagsSchema } from "@/lib/tag-schema";
import { itemEmbeddingText } from "@/lib/items";
import { embedText } from "@/lib/ai/embeddings";
import { checkImage, errorResponse, withoutEmbedding } from "@/lib/api";

export async function GET() {
  const items = await getStore().listItems();
  return Response.json({ items: items.map(withoutEmbedding) });
}

/** Save a tagged item: the cutout image + the tags the user reviewed. */
export async function POST(request: Request) {
  const form = await request.formData();
  const image = checkImage(form.get("image"));
  if (image instanceof Response) return image;

  const parsed = z
    .object({
      tags: storedTagsSchema,
      fitOnMe: z.enum(FIT_ON_ME),
      // Optional, same rule as editing: empty means no nickname.
      nickname: z.string().trim().max(60).nullable().transform((v) => v || null),
    })
    .safeParse({
      tags: JSON.parse(String(form.get("tags") ?? "null")),
      fitOnMe: form.get("fitOnMe"),
      nickname: form.get("nickname"),
    });
  if (!parsed.success) {
    return Response.json({ error: "Invalid tags.", details: z.treeifyError(parsed.error) }, { status: 400 });
  }

  try {
    const store = getStore();
    const imageId = await store.putImage(new Uint8Array(await image.arrayBuffer()), image.type);

    // The embedding powers "similar to this item". If it fails (rate limit), save anyway:
    // the item still works for outfits, and the embedding can be filled in later.
    let embedding: number[] | null = null;
    try {
      embedding = await embedText(itemEmbeddingText(parsed.data.tags, parsed.data.nickname));
    } catch (e) {
      console.warn("Item saved without embedding:", e);
    }

    const item = await store.createItem({
      imageId,
      status: "available",
      fitOnMe: parsed.data.fitOnMe,
      tags: parsed.data.tags,
      nickname: parsed.data.nickname,
      embedding,
    });
    return Response.json({ item: withoutEmbedding(item) }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Saving the item failed.");
  }
}
