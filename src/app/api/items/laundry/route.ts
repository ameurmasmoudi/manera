import { z } from "zod";
import { getStore } from "@/lib/store";

const bodySchema = z.object({ ids: z.array(z.string()).min(1).max(20) });

/** The user confirmed the laundry suggestion after "Wearing this": move those pieces to the laundry. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  const store = getStore();
  const updated = await Promise.all(parsed.data.ids.map((id) => store.updateItem(id, { status: "laundry" })));
  return Response.json({ changed: updated.filter(Boolean).length });
}
