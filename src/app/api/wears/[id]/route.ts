import { getStore } from "@/lib/store";

/** Undo a mis-tap on "Wearing this". */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/wears/[id]">) {
  const { id } = await ctx.params;
  return (await getStore().deleteWear(id))
    ? Response.json({ ok: true })
    : Response.json({ error: "Not found." }, { status: 404 });
}
