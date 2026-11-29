import { z } from "zod";
import { getStore } from "@/lib/store";

/** Roll back a bad update: the old version is copied as the newest one (history is never rewritten). */
export async function POST(request: Request) {
  const parsed = z.object({ id: z.string() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const store = getStore();
  const old = (await store.listTasteVersions(50)).find((v) => v.id === parsed.data.id);
  if (!old) return Response.json({ error: "Version not found." }, { status: 404 });
  const version = await store.saveTasteVersion({
    source: "restore", core: old.core, mood: old.mood, avoid: old.avoid,
    summary: `Restored the version from ${old.createdAt.slice(0, 10)}`,
  });
  return Response.json({ version });
}
