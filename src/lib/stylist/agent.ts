import "server-only";
import { isStepCount, ToolLoopAgent, type InferAgentUIMessage } from "ai";
import { z } from "zod";
import { agentModel } from "@/lib/ai/models";
import { BASE_INSTRUCTIONS, WRAP_UP_NOTE } from "./prompt";
import { checksContextSchema, stylistTools } from "./tools";

/**
 * A normal request takes 4-6 steps (inspo, check, fix + re-check, propose, wrap up).
 * 12 leaves room without looping forever, and stays under the free tier's requests per minute.
 */
export const MAX_STEPS = 12;

/**
 * The stylist agent (build step 6). ToolLoopAgent runs the same loop as
 * src/lib/agent/bare-loop.ts, plus streaming, tool execution and stop conditions.
 *
 * Fixed parts (role, playbook, rules) live in BASE_INSTRUCTIONS.
 * The per-request context (wardrobe pool, weather, profile...) comes in as a call option:
 *   - as text appended to the instructions (what the model reads),
 *   - as toolsContext for the tools that check outfits (what code reads; the model never sees it).
 */
export const stylistAgent = new ToolLoopAgent({
  model: agentModel(),
  instructions: BASE_INSTRUCTIONS,
  tools: stylistTools,
  stopWhen: isStepCount(MAX_STEPS),
  // Placeholder required by the types: every call replaces it in prepareCall with today's real data.
  toolsContext: { evaluate_outfit: { weather: null, coldOffset: 0, today: "" }, propose_outfit: { weather: null, coldOffset: 0, today: "" } },
  callOptionsSchema: z.object({ context: z.string(), checks: checksContextSchema }),
  prepareCall: ({ options, ...settings }) => ({
    ...settings,
    instructions: `${BASE_INSTRUCTIONS}\n\n${options.context}`,
    toolsContext: { evaluate_outfit: options.checks, propose_outfit: options.checks },
  }),
  // Last step: tools off, and the model is told to wrap up with what it has (partial results).
  prepareStep: ({ stepNumber, instructions }) => {
    if (stepNumber < MAX_STEPS - 1) return {};
    return {
      toolChoice: "none",
      instructions: typeof instructions === "string" ? `${instructions}\n\n${WRAP_UP_NOTE}` : instructions,
    };
  },
});

export type StylistUIMessage = InferAgentUIMessage<typeof stylistAgent>;
