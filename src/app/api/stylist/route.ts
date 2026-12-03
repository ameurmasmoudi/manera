import { after } from "next/server";
import { createAgentUIStreamResponse } from "ai";
import { stylistAgent, type StylistUIMessage } from "@/lib/stylist/agent";
import { buildStylistContext } from "@/lib/stylist/context";
import { assertApiKey } from "@/lib/ai/models";
import { errorResponse } from "@/lib/api";
import { maybeUpdateTaste } from "@/lib/taste/update";

// An agent loop with several model calls can take a while.
export const maxDuration = 120;

export async function POST(request: Request) {
  const { messages }: { messages: StylistUIMessage[] } = await request.json();
  try {
    assertApiKey();
    // Code builds the context fresh on every request: wardrobe pool, weather, profile, recent outfits.
    // Reactions the agent saved with record_feedback count as signals too.
    after(maybeUpdateTaste);
    const { text, weather, coldOffset, today } = await buildStylistContext();
    return createAgentUIStreamResponse({
      agent: stylistAgent,
      uiMessages: messages,
      options: { context: text, checks: { weather, coldOffset, today } },
    });
  } catch (error) {
    return errorResponse(error, "The stylist failed to start.");
  }
}
