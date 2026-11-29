import { getStore } from "@/lib/store";
import { feedbackSchema } from "@/lib/feedback";

/** Rate a suggested outfit: { rating, chips, note }, or { rating: null } to clear it. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/outfits/[id]">) {
  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = body?.rating === null ? { success: true as const, data: null } : feedbackSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid rating." }, { status: 400 });

  const outfit = await getStore().rateOutfit(id, parsed.data);
  return outfit ? Response.json({ feedback: outfit.feedback }) : Response.json({ error: "Not found." }, { status: 404 });
}
