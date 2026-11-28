import "server-only";
import { isStepCount, ToolLoopAgent, type InferAgentUIMessage } from "ai";
import { z } from "zod";
import { agentModel } from "@/lib/ai/models";
import { BASE_INSTRUCTIONS, WRAP_UP_NOTE } from "./prompt";
import { stylistTools } from "./tools";

/** A normal request takes 6-8 steps; 12 leaves room without looping forever. */
export const MAX_STEPS = 12;

/**
 * The stylist agent (build step 6). ToolLoopAgent runs the same loop as
 * src/lib/agent/bare-loop.ts, plus streaming, tool execution and stop conditions.
 *
 * Fixed parts (role, playbook, rules) live in BASE_INSTRUCTIONS.
 * The per-request context (wardrobe pool, weather, profile...) comes in as a call option.
 */
export const stylistAgent = new ToolLoopAgent({
  model: agentModel(),
  instructions: BASE_INSTRUCTIONS,
  tools: stylistTools,
  stopWhen: isStepCount(MAX_STEPS),
  callOptionsSchema: z.object({ context: z.string() }),
  prepareCall: ({ options, ...settings }) => ({
    ...settings,
    instructions: `${BASE_INSTRUCTIONS}\n\n${options.context}`,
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
