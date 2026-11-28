import { tagItem } from "@/lib/tagging";
import { assertApiKey } from "@/lib/ai/models";
import { checkImage, errorResponse } from "@/lib/api";

/** Tags one clothing photo. Nothing is saved here: the user reviews the tags first. */
export async function POST(request: Request) {
  const form = await request.formData();
  const image = checkImage(form.get("image"));
  if (image instanceof Response) return image;

  try {
    assertApiKey();
    const tags = await tagItem(new Uint8Array(await image.arrayBuffer()), image.type);
    return Response.json({ tags });
  } catch (error) {
    return errorResponse(error, "Tagging failed. Check the server logs.");
  }
}
