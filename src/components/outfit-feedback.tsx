"use client";

import { useState } from "react";
import { Check, Scales, ThumbsDown, ThumbsUp, TShirt, WashingMachine } from "@phosphor-icons/react";
import { FEEDBACK_CHIPS, type FeedbackChip, type OutfitFeedback, type Rating } from "@/lib/store/types";
import { celebrate } from "./bouton";

const RATING_BUTTONS: { rating: Rating; label: string; Icon: typeof ThumbsUp }[] = [
  { rating: "good", label: "Good", Icon: ThumbsUp },
  { rating: "bad", label: "Bad", Icon: ThumbsDown },
  { rating: "nuance", label: "Nuance", Icon: Scales },
];

type LaundryPiece = { id: string; name: string; suggested: boolean };
type WearState =
  | { step: "logging" }
  | { step: "ask"; wearId: string; pieces: LaundryPiece[]; picked: string[] }
  | { step: "done"; wearId: string; moved: number };

/** The browser's own date: "today" for the user, whatever time zone the server runs in. */
const localToday = () => new Date().toLocaleDateString("en-CA");
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });

/**
 * Rating (good / bad / nuance + chips + note) and "Wearing this" for one outfit.
 * Ratings save on every tap: no submit button, one tap is the whole job.
 */
export function OutfitFeedbackBar({ outfitId, feedback, wornOn }: {
  outfitId: string;
  feedback: OutfitFeedback | null;
  wornOn: string[];
}) {
  // Follow the prop when it changes (the stylist recorded a reaction from the chat), otherwise keep local edits.
  const [synced, setSynced] = useState(feedback);
  const [current, setCurrent] = useState(feedback);
  if (feedback !== synced) {
    setSynced(feedback);
    setCurrent(feedback);
  }
  const [note, setNote] = useState(feedback?.note ?? "");
  const [wear, setWear] = useState<WearState | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(next: { rating: Rating; chips: FeedbackChip[]; note: string } | null) {
    const before = current;
    setCurrent(next && { ...next, at: new Date().toISOString() });
    setError(null);
    try {
      const res = await fetch(`/api/outfits/${outfitId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next ?? { rating: null }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Saving failed");
      if (next?.rating === "good" && before?.rating !== "good") celebrate();
    } catch (e) {
      setCurrent(before);
      setError(e instanceof Error ? e.message : "Saving the rating failed.");
    }
  }

  function rate(rating: Rating) {
    // Tapping the active rating clears it. Switching to "good" drops the complaint chips.
    if (current?.rating === rating) return save(null);
    save({ rating, chips: rating === "good" ? [] : (current?.chips ?? []), note });
  }

  function toggleChip(chip: FeedbackChip) {
    if (!current) return;
    const chips = current.chips.includes(chip) ? current.chips.filter((c) => c !== chip) : [...current.chips, chip];
    save({ rating: current.rating, chips, note });
  }

  function saveNote() {
    if (current && note.trim() !== current.note) save({ rating: current.rating, chips: current.chips, note: note.trim() });
  }

  async function logWear() {
    setWear({ step: "logging" });
    setError(null);
    try {
      const res = await fetch("/api/wears", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ outfitId, wornOn: localToday() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Logging failed");
      celebrate();
      const pieces = data.laundry as LaundryPiece[];
      setWear(pieces.length
        ? { step: "ask", wearId: data.wear.id, pieces, picked: pieces.filter((p) => p.suggested).map((p) => p.id) }
        : { step: "done", wearId: data.wear.id, moved: 0 });
    } catch (e) {
      setWear(null);
      setError(e instanceof Error ? e.message : "Logging failed.");
    }
  }

  async function undoWear(wearId: string) {
    const res = await fetch(`/api/wears/${wearId}`, { method: "DELETE" });
    if (res.ok) setWear(null);
    else setError("Couldn't undo. Try again.");
  }

  async function moveToLaundry(state: Extract<WearState, { step: "ask" }>) {
    if (state.picked.length === 0) return setWear({ step: "done", wearId: state.wearId, moved: 0 });
    const res = await fetch("/api/items/laundry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids: state.picked }),
    });
    if (!res.ok) return setError("Couldn't update the laundry. Try again.");
    setWear({ step: "done", wearId: state.wearId, moved: (await res.json()).changed });
  }

  const wornToday = wornOn.includes(localToday());

  return (
    <div className="flex flex-col gap-3 border-t border-line p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {RATING_BUTTONS.map(({ rating, label, Icon }) => {
          const on = current?.rating === rating;
          return (
            <button key={rating} type="button" onClick={() => rate(rating)} aria-pressed={on}
              className={`chip gap-1.5 ${on ? "chip-on" : "hover:text-ink"}`}>
              <Icon size={15} weight={on ? "fill" : "regular"} />{label}
            </button>
          );
        })}
        <span className="flex-1" />
        {!wear && (
          <button type="button" onClick={logWear} className="chip gap-1.5 border-accent text-accent hover:bg-accent hover:text-on-accent">
            <TShirt size={15} />{wornToday ? "Wearing it again" : "Wearing this"}
          </button>
        )}
      </div>

      {current && current.rating !== "good" && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="What was off?">
          {FEEDBACK_CHIPS.map((chip) => {
            const on = current.chips.includes(chip);
            return (
              <button key={chip} type="button" onClick={() => toggleChip(chip)} aria-pressed={on}
                className={`chip py-1! text-xs! ${on ? "chip-on" : "hover:text-ink"}`}>
                {chip}
              </button>
            );
          })}
        </div>
      )}

      {current && (
        <label className="flex flex-col gap-1">
          <span className="sr-only">Note for the stylist</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={saveNote}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            maxLength={500}
            placeholder={current.rating === "good" ? "What did you like? (optional)" : "Anything else? (optional)"}
            className="field py-2! text-sm"
          />
        </label>
      )}

      {wear?.step === "logging" && <p className="text-sm text-muted">Logging…</p>}

      {wear?.step === "ask" && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-bg-deep p-3">
          <p className="flex items-center gap-2 text-sm">
            <WashingMachine size={16} className="shrink-0 text-muted" />
            Logged for today. Put these in the laundry after?
          </p>
          <div className="flex flex-wrap gap-1.5">
            {wear.pieces.map((p) => {
              const on = wear.picked.includes(p.id);
              return (
                <button key={p.id} type="button" aria-pressed={on}
                  onClick={() => setWear({ ...wear, picked: on ? wear.picked.filter((id) => id !== p.id) : [...wear.picked, p.id] })}
                  className={`chip py-1! text-xs! capitalize ${on ? "chip-on" : "hover:text-ink"}`}>
                  {p.name}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn py-1.5! text-sm" onClick={() => moveToLaundry(wear)} disabled={wear.picked.length === 0}>
              Move {wear.picked.length || ""} to laundry
            </button>
            <button type="button" className="btn-ghost py-1.5! text-sm" onClick={() => setWear({ step: "done", wearId: wear.wearId, moved: 0 })}>
              Not now
            </button>
            <button type="button" className="btn-ghost py-1.5! text-sm" onClick={() => undoWear(wear.wearId)}>Undo</button>
          </div>
        </div>
      )}

      {wear?.step === "done" && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Check size={14} />
          Logged for today{wear.moved ? `, ${wear.moved} ${wear.moved === 1 ? "piece" : "pieces"} in the laundry` : ""}.
          <button type="button" onClick={() => undoWear(wear.wearId)} className="underline underline-offset-2 hover:text-ink">Undo</button>
        </p>
      )}

      {!wear && wornOn.length > 0 && (
        <p className="text-xs text-muted">Worn {wornOn.slice(0, 3).map(shortDate).join(", ")}{wornOn.length > 3 ? ` +${wornOn.length - 3}` : ""}</p>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
