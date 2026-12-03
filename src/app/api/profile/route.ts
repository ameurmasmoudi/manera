import { z } from "zod";
import { getStore } from "@/lib/store";

const patchSchema = z.object({
  styleLine: z.string().max(300).optional(),
  bodyNotes: z.string().max(600).optional(),
  location: z
    .object({ label: z.string().max(120), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })
    .nullable()
    .optional(),
  coldOffset: z.number().int().min(-6).max(8).optional(),
});

export async function GET() {
  return Response.json({ profile: await getStore().getProfile() });
}

export async function PATCH(request: Request) {
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Invalid profile." }, { status: 400 });
  return Response.json({ profile: await getStore().updateProfile(parsed.data) });
}
