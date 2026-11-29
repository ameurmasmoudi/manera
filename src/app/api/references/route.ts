import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getStore } from "@/lib/store";
import { maybeUpdateTaste } from "@/lib/taste/update";
import { assertApiKey } from "@/lib/ai/models";
import { embedText } from "@/lib/ai/embeddings";
import { extractOutfits, referenceEmbeddingText } from "@/lib/references/extract";
import { findDuplicate } from "@/lib/references/search";
import { checkImage, errorResponse, withoutEmbedding } from "@/lib/api";

export async function GET() {
  const refs = await getStore().listReferences();
  return Response.json({ references: refs.map(withoutEmbedding) });
}

/**
 * Screenshot → vision model extracts outfit(s) → embed each → skip near-duplicates → save.
 * One screenshot can hold several outfits; each becomes its own reference.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const image = checkImage(form.get("image"));
  if (image instanceof Response) return image;

  try {
    assertApiKey();
    after(maybeUpdateTaste); // saved inspo is a taste signal
    const store = getStore();
    const bytes = new Uint8Array(await image.arrayBuffer());

    const outfits = await extractOutfits(bytes, image.type);
    if (outfits.length === 0) {
      return Response.json({ error: "No outfit found in this screenshot." }, { status: 422 });
    }

    const existing = await store.listReferences();
    const fresh = [];
    const duplicates: string[] = [];
    for (const o of outfits) {
      const embedding = await embedText(referenceEmbeddingText(o));
      const dup = findDuplicate([...existing, ...fresh.map((f) => ({ ...f, id: "", createdAt: "" }))], embedding);
      if (dup) {
        duplicates.push(o.who);
        continue;
      }
      fresh.push({
        imageId: "",
        screenshotId: "",
        who: o.who,
        annotation: o.annotation,
        pieces: o.pieces,
        keyPieces: o.key_pieces,
        formality: o.formality,
        seasons: o.seasons,
        vibe: o.vibe.map((v) => v.toLowerCase()),
        colors: o.colors,
        embedding,
      });
    }

    if (fresh.length === 0) {
      return Response.json({ references: [], duplicates, message: "Already saved: this looks like a reference you have." });
    }

    // Only store the screenshot once we know at least one outfit is new.
    const imageId = await store.putImage(bytes, image.type);
    const screenshotId = randomUUID();
    const created = await store.createReferences(fresh.map((f) => ({ ...f, imageId, screenshotId })));
    return Response.json({ references: created.map(withoutEmbedding), duplicates }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Saving the reference failed.");
  }
}
