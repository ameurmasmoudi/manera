import { getStore } from "@/lib/store";

export async function DELETE(_req: Request, ctx: RouteContext<"/api/references/[id]">) {
  const { id } = await ctx.params;
  const store = getStore();
  const refs = await store.listReferences();
  const ref = refs.find((r) => r.id === id);
  if (!ref) return Response.json({ error: "Not found." }, { status: 404 });

  await store.deleteReference(id);
  // The screenshot is shared by every outfit extracted from it: delete it with the last one.
  if (!refs.some((r) => r.id !== id && r.imageId === ref.imageId)) {
    await store.deleteImage(ref.imageId);
  }
  return Response.json({ ok: true });
}
