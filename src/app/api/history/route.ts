import { getHistory } from "@/lib/history";

/** Rated and unrated outfits grouped by day, with wear dates and the stylist health numbers. */
export async function GET() {
  return Response.json(await getHistory());
}
