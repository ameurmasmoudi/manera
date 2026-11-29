"use client";

import { useState } from "react";
import { ArrowCounterClockwise, CircleNotch, PencilSimple, Sparkle } from "@phosphor-icons/react";
import type { Taste, TasteVersion } from "@/lib/store/types";

export type TasteData = { versions: TasteVersion[]; pending: number; updateAt: number };

const PARTS: { key: keyof Taste; label: string; hint: string; max: number }[] = [
  { key: "core", label: "Core taste", hint: "What stays true about your style", max: 700 },
  { key: "mood", label: "Current mood", hint: "What you lean toward lately", max: 500 },
  { key: "avoid", label: "Avoid", hint: "What keeps not working", max: 500 },
];
const SOURCE: Record<TasteVersion["source"], string> = { ai: "by the stylist", user: "by you", restore: "restored" };
const date = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });

/** The taste profile: the AI writes it from your signals, you can edit or roll it back. */
export function TasteSection({ initial }: { initial: TasteData }) {
  const [data, setData] = useState(initial);
  const [editing, setEditing] = useState<Taste | null>(null);
  const [busy, setBusy] = useState<"update" | "save" | "restore" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const current = data.versions[0];

  async function refresh() {
    const res = await fetch("/api/taste");
    if (res.ok) setData(await res.json());
  }

  async function call(kind: NonNullable<typeof busy>, url: string, init: RequestInit) {
    setBusy(kind);
    setMessage(null);
    try {
      const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
      if (body.updated === false) setMessage(body.reason);
      await refresh();
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const updateButton = (label: string) => (
    <button type="button" className="btn-ghost" disabled={busy !== null || data.pending === 0}
      onClick={() => call("update", "/api/taste/update", { method: "POST" })}>
      {busy === "update" ? <CircleNotch size={16} className="animate-spin" /> : <Sparkle size={16} />}
      {busy === "update" ? "Writing…" : label}
    </button>
  );

  return (
    <section className="flex flex-col gap-4 border-t border-line pt-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-tight">Your taste</h2>
        <p className="text-sm text-muted">
          The stylist writes this from your ratings, wears and saved inspo, and reads it before every outfit.
          Edit anything: your words win.
        </p>
      </div>

      {!current && !editing && (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line p-5">
          <p className="text-sm">
            Not written yet. It starts after {data.updateAt} signals (ratings, wears or saved inspo).
            You have {data.pending}.
          </p>
          <div className="flex flex-wrap gap-2">
            {data.pending > 0 && updateButton("Write it now")}
            <button type="button" className="btn-ghost" onClick={() => setEditing({ core: "", mood: "", avoid: "" })}>
              <PencilSimple size={16} />Write it myself
            </button>
          </div>
        </div>
      )}

      {current && !editing && (
        <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
          {PARTS.map(({ key, label }) => (
            <div key={key} className="flex flex-col gap-1">
              <span className="label">{label}</span>
              <p className="text-[15px] leading-relaxed">{current[key] || <span className="text-muted">Nothing yet.</span>}</p>
            </div>
          ))}
          <p className="text-xs text-muted">
            {date(current.createdAt)}, {SOURCE[current.source]}{current.summary && current.source === "ai" ? `: ${current.summary}` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost" onClick={() => setEditing({ core: current.core, mood: current.mood, avoid: current.avoid })}>
              <PencilSimple size={16} />Edit
            </button>
            {updateButton(data.pending ? `Update now (${data.pending} new)` : "Up to date")}
          </div>
          {data.pending > 0 && data.pending < data.updateAt && (
            <p className="text-xs text-muted">Updates on its own after {data.updateAt} new signals.</p>
          )}
        </div>
      )}

      {editing && (
        <form className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await call("save", "/api/taste", { method: "PUT", body: JSON.stringify(editing) })) setEditing(null);
          }}>
          {PARTS.map(({ key, label, hint, max }) => (
            <label key={key} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{label}</span>
              <textarea value={editing[key]} maxLength={max} rows={3} placeholder={hint} className="field leading-relaxed"
                onChange={(e) => setEditing({ ...editing, [key]: e.target.value })} />
            </label>
          ))}
          <div className="flex gap-2">
            <button type="submit" className="btn" disabled={busy !== null}>{busy === "save" ? "Saving" : "Save"}</button>
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      {message && <p className="text-sm text-muted">{message}</p>}

      {data.versions.length > 1 && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-muted hover:text-ink">Earlier versions ({data.versions.length - 1})</summary>
          <ol className="mt-3 flex flex-col divide-y divide-line">
            {data.versions.slice(1).map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 py-3">
                <div className="flex flex-col gap-0.5 text-sm">
                  <span>{date(v.createdAt)}, {SOURCE[v.source]}</span>
                  {v.summary && <span className="text-muted">{v.summary}</span>}
                  <span className="line-clamp-2 text-xs text-muted">{v.core}</span>
                </div>
                <button type="button" className="btn-ghost shrink-0 py-1.5! text-sm" disabled={busy !== null}
                  onClick={() => call("restore", "/api/taste/restore", { method: "POST", body: JSON.stringify({ id: v.id }) })}>
                  <ArrowCounterClockwise size={14} />Restore
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
