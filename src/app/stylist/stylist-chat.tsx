"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, Check, CircleNotch, Stop, Warning } from "@phosphor-icons/react";
import type { StylistUIMessage } from "@/lib/stylist/agent";
import type { OutfitFeedback } from "@/lib/store/types";
import { OutfitCard, OutfitSkeleton } from "@/components/outfit-card";
import { Bouton, BoutonStage, type BoutonState } from "@/components/bouton";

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
  // One bouton for the whole page: on the empty chat he stands on a placeholder (heroRef), and on the
  // first message that same bouton flies to the middle. No swap, so nothing pops.
  const heroRef = useRef<HTMLDivElement>(null);
  const [heroAt, setHeroAt] = useState<{ x: number; y: number } | null>(null);
  // First message: the greeting fades out for a moment before the chat takes its place.
  const [leaving, setLeaving] = useState(false);
  const hello = useHello();
  const { messages, sendMessage, status, stop, error, regenerate } = useChat<StylistUIMessage>({
    transport: new DefaultChatTransport({ api: "/api/stylist" }),
  });
  const busy = status === "submitted" || status === "streaming" || leaving;
  const empty = messages.length === 0;
  const boutonState = useDockState(messages, busy);
  // Working on a fresh answer: he takes the middle of the screen. Once outfits show, he moves aside.
  const spot = boutonState === "think" ? "center" : "perch";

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

  // Keep the hero spot on the placeholder while the greeting shows (it can move on resize and scroll).
  useLayoutEffect(() => {
    if (!empty || leaving) return;
    const measure = () => {
      const r = heroRef.current?.getBoundingClientRect();
      if (r) setHeroAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    return () => { window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure); };
  }, [empty, leaving]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  function send(text: string) {
    if (!text.trim() || busy) return;
    setInput("");
    if (!empty) return void sendMessage({ text: text.trim() });
    // bouton takes off right away; the chat appears once the greeting has faded.
    setLeaving(true);
    setTimeout(() => { sendMessage({ text: text.trim() }); setLeaving(false); }, 350);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 md:px-6">
      <div className="flex-1 py-6 md:py-10">
        {messages.length === 0 ? (
          <EmptyState availableCount={availableCount} onPick={send} heroRef={heroRef} leaving={leaving} />
        ) : (
          <ol className="flex flex-col gap-6">
            {messages.map((m) => (
              <li key={m.id} className={m.role === "user" ? "flex justify-end animate-[card-in_.4s_ease-out_both]" : "flex flex-col gap-3"}>
                {m.role === "user"
                  ? <p className="max-w-[85%] rounded-3xl rounded-br-md bg-ink px-4 py-2.5 text-sm font-medium text-bg">{m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}</p>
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

      {/* One bouton per screen: on the empty state he is the big one, in a conversation he floats. */}
      {availableCount > 0 && (!empty || heroAt) && (
        <BoutonStage
          state={empty ? (leaving ? "think" : hello) : boutonState}
          spot={empty ? (leaving ? "center" : "hero") : spot}
          say={empty ? (leaving ? "Digging through your wardrobe" : null) : boutonLine(boutonState, messages, status)}
          heroAt={heroAt}
        />
      )}

      <div className="sticky bottom-20 z-40 mb-4 flex items-end md:bottom-4">
      <form
        onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="flex flex-1 items-end gap-2 rounded-[1.75rem] border border-line bg-surface p-1.5 pl-4 shadow-[0_10px_30px_-10px_rgb(10_20_15/0.6)]"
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
      </div>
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
      {running ? <CircleNotch size={14} className="animate-spin text-accent" /> : <Check size={14} weight="bold" className="text-accent" />}
      {label}
    </p>
  );
}

function EmptyState({ availableCount, onPick, heroRef, leaving }: {
  availableCount: number;
  onPick: (text: string) => void;
  heroRef: React.RefObject<HTMLDivElement | null>;
  leaving: boolean;
}) {
  if (availableCount === 0) {
    return (
      <div className="flex flex-col items-center gap-4 pt-6 text-center">
        <Bouton state="laundry" size={220} className="-my-6" />
        <h1 className="text-3xl font-bold md:text-4xl">Nothing to style yet.</h1>
        <p className="max-w-md text-muted">Add the clothes you wear most. Ten items is enough to start getting outfits.</p>
        <Link href="/add" className="btn">Add your first item</Link>
      </div>
    );
  }
  return (
    <div className={`flex flex-col items-center gap-6 pt-4 text-center transition-[opacity,translate] duration-300 ${leaving ? "-translate-y-2 opacity-0" : ""}`}>
      {/* Placeholder: the page's one floating bouton (BoutonStage) stands here. */}
      <div ref={heroRef} className="-my-6 size-60" aria-hidden="true" />
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold md:text-5xl">Hey! What are we dressing for?</h1>
        <p className="text-muted">Outfits from the <span className="font-semibold text-accent">{availableCount}</span> pieces you can wear today.</p>
      </div>
      <div className="flex max-w-lg flex-wrap justify-center gap-2">
        {STARTERS.map((s) => <button key={s} className="chip hover:border-accent hover:text-ink" onClick={() => onPick(s)}>{s}</button>)}
      </div>
    </div>
  );
}

/** "hey" for a couple of seconds after the page opens, then idle. */
function useHello(): BoutonState {
  const [state, setState] = useState<BoutonState>("hey");
  useEffect(() => {
    const t = setTimeout(() => setState("idle"), 2200);
    return () => clearTimeout(t);
  }, []);
  return state;
}

/**
 * What the docked bouton does, following the chat (design/README.md):
 * thinking while the stylist works, "here's your fit" while outfits arrive and a few seconds after,
 * a hop when you like or wear one, idle otherwise.
 */
function useDockState(messages: StylistUIMessage[], busy: boolean): BoutonState {
  const last = messages.at(-1);
  const lastHasOutfit = last?.role === "assistant" && last.parts.some(
    (p) => p.type === "tool-propose_outfit" && p.state === "output-available" && p.output.ok,
  );

  // Keep presenting for a moment after the answer finishes.
  const [prevBusy, setPrevBusy] = useState(busy);
  const [linger, setLinger] = useState(false);
  if (busy !== prevBusy) {
    setPrevBusy(busy);
    setLinger(!busy && lastHasOutfit);
  }
  useEffect(() => {
    if (!linger) return;
    const t = setTimeout(() => setLinger(false), 3500);
    return () => clearTimeout(t);
  }, [linger]);

  // OutfitFeedbackBar fires this when you rate an outfit "good" or wear it.
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const onApproved = () => {
      setApproved(true);
      clearTimeout(t);
      t = setTimeout(() => setApproved(false), 1700);
    };
    window.addEventListener("bouton:approved", onApproved);
    return () => { window.removeEventListener("bouton:approved", onApproved); clearTimeout(t); };
  }, []);

  if (approved) return "approved";
  if (busy) return lastHasOutfit ? "present" : "think";
  return linger ? "present" : "idle";
}

/** What bouton says in his bubble: what he's doing while he works, a word when you like something. */
function boutonLine(state: BoutonState, messages: StylistUIMessage[], status: string): string | null {
  if (state === "approved") return "Nice pick!";
  if (state === "present") return "Here's what I found";
  if (state !== "think") return null;
  const last = messages.at(-1);
  const part = status === "submitted" || last?.role !== "assistant" ? undefined : last.parts.findLast((p) => p.type !== "step-start");
  switch (part?.type) {
    case "tool-search_references": return "Looking at your inspo";
    case "tool-evaluate_outfit": return "Checking it works for today";
    case "tool-propose_outfit": return "Laying it out";
    case "tool-record_feedback": return "Noting that";
    case "text": return "Writing it up";
    default: return "Digging through your wardrobe";
  }
}

function readError(error: Error): string {
  // Our API returns { error: "..." } JSON; useChat surfaces the raw body as the message.
  try {
    return JSON.parse(error.message).error ?? error.message;
  } catch {
    return error.message || "Something went wrong.";
  }
}
