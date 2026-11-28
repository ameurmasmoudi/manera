import { getStore } from "@/lib/store";

/** One tap after laundry day: everything marked "laundry" is available again. */
export async function POST() {
  const changed = await getStore().laundryDone();
  return Response.json({ changed });
}
