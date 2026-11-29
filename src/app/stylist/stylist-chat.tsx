"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Check, CircleNotch, Stop, Warning } from "@phosphor-icons/react";
import type { StylistUIMessage } from "@/lib/stylist/agent";
import type { OutfitFeedback } from "@/lib/store/types";
import { OutfitCard, OutfitSkeleton } from "@/components/outfit-card";

const STARTERS = [
  "Dinner date tonight",
  "Something easy for the office",
  "Casual weekend, nothing boring",
  "Surprise me with a stretch option",
];

/** Friendly progress labels for each tool (docs/agent-design.md, Q6). */
const PROGRESS: Record<string, [running: string, done: string]> = {
  "tool-search_references": ["Looking at your saved inspo", "Checked your inspo"],
};

export function StylistChat({ availableCount }: { availableCount: number }) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const { messages, sendMessage, status, stop, error, regenerate } = useChat<StylistUIMessage>({
    transport: new DefaultChatTransport({ api: "/api/stylist" }),
  });
  const busy = status === "submitted" || status === "streaming";

  // Read once across the whole chat:
  //  - outfits replaced by a follow-up edit are dimmed instead of shown as a 4th option,
  //  - reactions the stylist recorded ("love option 3") show up on that outfit's card.
  const { replaced, agentFeedback } = useMemo(() => {
    const replaced = new Set<string>();
    const agentFeedback = new Map<string, OutfitFeedback>();
    for (const m of messages)
      for (const p of m.parts) {
        if (p.type === "tool-propose_outfit" && p.state === "output-available" && p.output.ok && p.output.replaces)
          replaced.add(p.output.replaces);
        if (p.type === "tool-record_feedback" && p.state === "output-available" && p.output.ok)
          agentFeedback.set(p.output.outfit_id, p.output.feedback);
      }
    return { replaced, agentFeedback };
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function send(text: string) {
    if (!text.trim() || busy) return;
    sendMessage({ text: text.trim() });
    setInput("");
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 md:px-6">
      <div className="flex-1 py-6 md:py-10">
        {messages.length === 0 ? (
          <EmptyState availableCount={availableCount} onPick={send} />
        ) : (
          <ol className="flex flex-col gap-6">
            {messages.map((m) => (
              <li key={m.id} className={m.role === "user" ? "flex justify-end" : "flex flex-col gap-3"}>
                {m.role === "user"
                  ? <p className="max-w-[85%] rounded-2xl bg-ink px-4 py-2.5 text-sm text-bg">{m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}</p>
                  : m.parts.map((part, i) => <AssistantPart key={i} part={part} replaced={replaced} agentFeedback={agentFeedback} />)}
              </li>
            ))}
            {status === "submitted" && <ProgressRow label="Thinking" running />}
          </ol>
        )}

        {error && (
          <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl bg-warn-soft p-4 text-sm text-warn">
            <p className="flex gap-2"><Warning size={18} className="shrink-0" />{readError(error)}</p>
            <button className="btn-ghost" onClick={() => regenerate()}>Try again</button>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="sticky bottom-20 mb-4 flex items-end gap-2 rounded-[1.75rem] border border-line bg-surface p-1.5 pl-4 shadow-[0_8px_30px_-12px_rgb(20_22_21/0.25)] md:bottom-4"
      >
        <label htmlFor="ask" className="sr-only">Ask your stylist</label>
        <textarea
          id="ask"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          placeholder="What's the occasion?"
          className="max-h-32 flex-1 resize-none bg-transparent py-2.5 text-sm outline-none placeholder:text-muted"
        />
        {busy ? (
          <button type="button" onClick={() => stop()} className="btn h-10 w-10 p-0!" aria-label="Stop"><Stop size={16} weight="fill" /></button>
        ) : (
          <button type="submit" disabled={!input.trim()} className="btn h-10 w-10 p-0!" aria-label="Send"><ArrowUp size={18} weight="bold" /></button>
        )}
      </form>
    </main>
  );
}

function AssistantPart({ part, replaced, agentFeedback }: {
  part: StylistUIMessage["parts"][number];
  replaced: Set<string>;
  agentFeedback: Map<string, OutfitFeedback>;
}) {
  switch (part.type) {
    case "text":
      return part.text.trim() ? <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{part.text}</p> : null;

    case "tool-search_references": {
      const [running, done] = PROGRESS[part.type];
      if (part.state === "output-available") {
        const n = part.output.results.length;
        return <ProgressRow label={n ? `${done} (${n} ${n === 1 ? "match" : "matches"})` : done} />;
      }
      if (part.state === "output-error") return <ProgressRow label="Couldn't read your inspo, continuing without it" />;
      return <ProgressRow label={running} running />;
    }

    case "tool-evaluate_outfit": {
      if (part.state === "output-available") {
        const { verdict, issues } = part.output;
        const n = issues.filter((i) => i.severity !== "note").length;
        return <ProgressRow label={verdict === "ok" ? "Checked an outfit, looks right" : `Checked an outfit, fixing ${n} ${n === 1 ? "thing" : "things"}`} />;
      }
      if (part.state === "output-error") return <ProgressRow label="Couldn't check an outfit, continuing" />;
      return <ProgressRow label="Checking an outfit" running />;
    }

    case "tool-propose_outfit": {
      if (part.state === "output-available") {
        // A rejected outfit goes back to the agent, which fixes it and tries again.
        if (!part.output.ok) return <ProgressRow label="Fixing an outfit" running />;
        const id = part.output.outfit_id;
        return <OutfitCard outfit={part.output} replaced={replaced.has(id)} feedback={agentFeedback.get(id)} />;
      }
      if (part.state === "output-error") return <ProgressRow label="One outfit failed to load" />;
      return <OutfitSkeleton />;
    }

    case "tool-record_feedback":
      if (part.state === "output-available" && part.output.ok) return <ProgressRow label="Noted for next time" />;
      if (part.state === "output-available" || part.state === "output-error") return null;
      return <ProgressRow label="Noting that" running />;

    default:
      return null;
  }
}

function ProgressRow({ label, running }: { label: string; running?: boolean }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      {running ? <CircleNotch size={14} className="animate-spin" /> : <Check size={14} />}
      {label}
    </p>
  );
}

function EmptyState({ availableCount, onPick }: { availableCount: number; onPick: (text: string) => void }) {
  if (availableCount === 0) {
    return (
      <div className="flex flex-col items-start gap-4 pt-10">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Your stylist needs a wardrobe first.</h1>
        <p className="max-w-md text-muted">Add the clothes you wear most. Ten items is enough to start getting outfits.</p>
        <Link href="/add" className="btn">Add your first item</Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6 pt-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">What are we dressing for?</h1>
        <p className="text-muted">Outfits from the {availableCount} items you can wear today.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {STARTERS.map((s) => <button key={s} className="chip hover:text-ink" onClick={() => onPick(s)}>{s}</button>)}
      </div>
    </div>
  );
}

function readError(error: Error): string {
  // Our API returns { error: "..." } JSON; useChat surfaces the raw body as the message.
  try {
    return JSON.parse(error.message).error ?? error.message;
  } catch {
    return error.message || "Something went wrong.";
  }
}
