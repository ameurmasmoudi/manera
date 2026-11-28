import { createAgentUIStreamResponse } from "ai";
import { stylistAgent, type StylistUIMessage } from "@/lib/stylist/agent";
import { buildStylistContext } from "@/lib/stylist/context";
import { assertApiKey } from "@/lib/ai/models";
import { errorResponse } from "@/lib/api";

// An agent loop with several model calls can take a while.
export const maxDuration = 120;

export async function POST(request: Request) {
  const { messages }: { messages: StylistUIMessage[] } = await request.json();
  try {
    assertApiKey();
    // Code builds the context fresh on every request: wardrobe pool, weather, profile, recent outfits.
    const context = await buildStylistContext();
    return createAgentUIStreamResponse({
      agent: stylistAgent,
      uiMessages: messages,
      options: { context },
    });
  } catch (error) {
    return errorResponse(error, "The stylist failed to start.");
  }
}
