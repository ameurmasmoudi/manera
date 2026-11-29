import { after } from "next/server";
import { getStore } from "@/lib/store";
import { maybeUpdateTaste } from "@/lib/taste/update";
import { feedbackSchema } from "@/lib/feedback";

/** Rate a suggested outfit: { rating, chips, note }, or { rating: null } to clear it. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/outfits/[id]">) {
  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const parsed = body?.rating === null ? { success: true as const, data: null } : feedbackSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid rating." }, { status: 400 });

  // Every signal may trigger a taste update; after() runs it once the response is sent.
  after(maybeUpdateTaste);
  const outfit = await getStore().rateOutfit(id, parsed.data);
  return outfit ? Response.json({ feedback: outfit.feedback }) : Response.json({ error: "Not found." }, { status: 404 });
}
