import { getStore } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/images/[id]">) {
  const { id } = await ctx.params;
  const image = await getStore().getImage(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "Content-Type": image.mediaType,
      // Image ids never change content, so browsers can cache them forever.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
