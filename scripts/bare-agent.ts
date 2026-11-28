/**
 * Run the hand-written agent loop in your terminal and watch every step:
 *
 *   npm run agent:bare -- "what should I wear for a walk today?"
 */
import { runBareAgent } from "@/lib/agent/bare-loop";

const question = process.argv.slice(2).join(" ") || "What should I wear today?";
const short = (v: unknown) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 300 ? `${s.slice(0, 300)}… (${s.length} chars)` : s;
};

console.log(`\nYou: ${question}\n`);
runBareAgent(question, (e) => {
  if (e.type === "step") console.log(`── step ${e.step}: calling the model`);
  if (e.type === "tool-call") console.log(`   model asks for: ${e.name}(${JSON.stringify(e.input)})`);
  if (e.type === "tool-result") console.log(`   we ran it, result: ${short(e.output)}`);
  if (e.type === "answer") console.log(`\nStylist: ${e.text}\n`);
}).catch((err) => {
  console.error("\nFailed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
