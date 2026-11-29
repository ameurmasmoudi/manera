import { getStore } from "@/lib/store";

/**
 * Image URLs in the app stay short and stable (/api/images/<id>): they're in the stylist's tool
 * output and in the browser cache. With a bucket, this route only redirects to a temporary signed
 * link, so the bytes go from storage straight to the browser instead of through the function.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/images/[id]">) {
  const { id } = await ctx.params;
  const store = getStore();

  if (store.imageLink) {
    const link = await store.imageLink(id);
    if (!link) return new Response("Not found", { status: 404 });
    return new Response(null, {
      status: 307,
      // Well inside the link's lifetime (24 h, reused for 12 h), so a cached redirect never points to an expired link.
      headers: { Location: link, "Cache-Control": "private, max-age=21600" },
    });
  }

  // Local store: no bucket, serve the bytes.
  const image = await store.getImage(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "Content-Type": image.mediaType,
      // Image ids never change content, so browsers can cache them forever.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
