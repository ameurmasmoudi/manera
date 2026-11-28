import "server-only";
import { generateText, tool, type ModelMessage } from "ai";
import { z } from "zod";
import { agentModel } from "@/lib/ai/models";
import { getStore } from "@/lib/store";
import { compactItemLine } from "@/lib/items";
import { getWeather, weatherLine } from "@/lib/context/weather";

/**
 * STEP 5: an agent loop written by hand, to see that there's no magic.
 *
 *   ┌──────────────────────────────────────────────┐
 *   ▼                                              │
 *   send messages + tool list to the model         │
 *   │                                              │
 *   ├─ model asks for tools? ── yes ─► WE run them, append results ─┘
 *   │
 *   no ─► the text is the final answer
 *
 * The model never runs anything. It only writes "please call get_wardrobe".
 * Our code runs the tool and sends the result back in the next call.
 * The stylist agent (step 6) uses the AI SDK's ToolLoopAgent, which does exactly this for us.
 */

// Tools WITHOUT an `execute` function: the SDK only describes them to the model
// and hands the tool calls back to us instead of running them.
const tools = {
  get_wardrobe: tool({
    description: "List the clothes the user can wear right now (available items only), one line per item.",
    inputSchema: z.object({}),
  }),
  get_weather: tool({
    description: "Get today's weather where the user is.",
    inputSchema: z.object({}),
  }),
};

// Our side of each tool: plain functions.
async function runTool(name: string): Promise<unknown> {
  const store = getStore();
  switch (name) {
    case "get_wardrobe": {
      const items = (await store.listItems()).filter((i) => i.status === "available");
      return items.length ? items.map(compactItemLine) : "The wardrobe is empty.";
    }
    case "get_weather": {
      const { location } = await store.getProfile();
      return location ? weatherLine(await getWeather(location.lat, location.lon)) : "Unknown: no location set.";
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

export type LoopEvent =
  | { type: "step"; step: number }
  | { type: "tool-call"; name: string; input: unknown }
  | { type: "tool-result"; name: string; output: unknown }
  | { type: "answer"; text: string };

export async function runBareAgent(userMessage: string, onEvent: (e: LoopEvent) => void, maxSteps = 6): Promise<string> {
  // The model is stateless: this array IS its memory. It grows every step and is re-sent every call.
  const messages: ModelMessage[] = [{ role: "user", content: userMessage }];

  for (let step = 1; step <= maxSteps; step++) {
    onEvent({ type: "step", step });

    const result = await generateText({
      model: agentModel(),
      instructions:
        "You are a blunt, friendly personal stylist. Use the tools to look at the wardrobe and weather, then suggest one outfit using only real item ids from the wardrobe. Keep it short.",
      messages,
      tools,
    });

    // 1. Keep what the model said (including its tool requests) in the history.
    messages.push(...result.response.messages);

    // 2. No tool requests? Then this is the final answer.
    if (result.toolCalls.length === 0) {
      onEvent({ type: "answer", text: result.text });
      return result.text;
    }

    // 3. Run each requested tool ourselves and send the results back.
    for (const call of result.toolCalls) {
      onEvent({ type: "tool-call", name: call.toolName, input: call.input });
      const output = await runTool(call.toolName);
      onEvent({ type: "tool-result", name: call.toolName, output });
      messages.push({
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: call.toolCallId, // must match the request it answers
            toolName: call.toolName,
            output: { type: "json", value: output as never },
          },
        ],
      });
    }
  }

  // Safety net: never loop forever (and never burn the free quota).
  const stopped = "Stopped: reached the step limit before finishing.";
  onEvent({ type: "answer", text: stopped });
  return stopped;
}
