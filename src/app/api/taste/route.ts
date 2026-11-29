import { z } from "zod";
import { getStore } from "@/lib/store";
import { FIRST_UPDATE_AT, UPDATE_EVERY } from "@/lib/taste/evidence";

/** Current profile, version history, and how many new signals are waiting for the next AI update. */
export async function GET() {
  const store = getStore();
  const versions = await store.listTasteVersions(20);
  const lastAi = versions.find((v) => v.source === "ai");
  const pending = await store.countSignalsSince(lastAi?.createdAt ?? null);
  return Response.json({ versions, pending, updateAt: lastAi ? UPDATE_EVERY : FIRST_UPDATE_AT });
}

const editSchema = z.object({
  core: z.string().trim().max(700),
  mood: z.string().trim().max(500),
  avoid: z.string().trim().max(500),
});

/** The user edits the profile: saved as a "user" version, which the AI keeps on later updates. */
export async function PUT(request: Request) {
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid profile." }, { status: 400 });
  const version = await getStore().saveTasteVersion({ source: "user", summary: "Edited by you", ...parsed.data });
  return Response.json({ version });
}
