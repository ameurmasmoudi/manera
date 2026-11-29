import { assertApiKey } from "@/lib/ai/models";
import { errorResponse } from "@/lib/api";
import { updateTaste } from "@/lib/taste/update";

export const maxDuration = 60;

/** "Update now": runs the AI update without waiting for the usual 10 signals. */
export async function POST() {
  try {
    assertApiKey();
    return Response.json(await updateTaste({ force: true }));
  } catch (error) {
    return errorResponse(error, "Updating the taste profile failed.");
  }
}
