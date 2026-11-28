"use client";

import { FIT_ON_ME, SEASONS } from "@/lib/tag-schema";

/** Form pieces shared by "add item" (review) and "item detail" (edit). */

export function Select<T extends string>({ label, value, options, warn, onChange }: {
  label: string; value: T; options: readonly T[]; warn?: boolean; onChange: (v: T) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <FieldLabel text={label} warn={warn} />
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="field capitalize">
        {options.map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}
      </select>
    </label>
  );
}

export function TextField({ label, value, warn, onChange }: { label: string; value: string; warn?: boolean; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <FieldLabel text={label} warn={warn} />
      <input value={value} onChange={(e) => onChange(e.target.value)} className="field" />
    </label>
  );
}

export function Scale({ label, value, warn, hint, onChange }: {
  label: string; value: number; warn?: boolean; hint?: [string, string]; onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel text={label} warn={warn} />
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={n === value}
            className={`h-9 flex-1 rounded-full border text-sm transition-colors ${n === value ? "border-ink bg-ink text-bg" : "border-line text-muted hover:text-ink"}`}>
            {n}
          </button>
        ))}
      </div>
      {hint && <div className="flex justify-between text-[11px] text-muted"><span>{hint[0]}</span><span>{hint[1]}</span></div>}
    </div>
  );
}

export function SeasonPicker({ value, onChange }: { value: (typeof SEASONS)[number][]; onChange: (v: (typeof SEASONS)[number][]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label">Seasons</span>
      <div className="flex flex-wrap gap-2">
        {SEASONS.map((s) => {
          const on = value.includes(s);
          return (
            <button key={s} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])}
              className={`chip capitalize ${on ? "chip-on" : ""}`}>
              {s}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The one tap that matters most: the photo shows the cut, only the user knows the fit. */
export function FitPicker({ value, guess, onChange }: {
  value: (typeof FIT_ON_ME)[number]; guess?: string; onChange: (v: (typeof FIT_ON_ME)[number]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">How does it fit <em>you</em>?</span>
      <div className="grid grid-cols-4 gap-2">
        {FIT_ON_ME.map((f) => (
          <button key={f} type="button" aria-pressed={f === value} onClick={() => onChange(f)}
            className={`rounded-full border py-2 text-sm capitalize transition-colors ${f === value ? "border-accent bg-accent text-on-accent" : "border-line text-ink hover:bg-surface"}`}>
            {f}
          </button>
        ))}
      </div>
      {guess && <p className="text-xs text-muted">Pre-filled with Gemini&apos;s guess ({guess}). Tap to correct.</p>}
    </div>
  );
}

function FieldLabel({ text, warn }: { text: string; warn?: boolean }) {
  return (
    <span className={`label ${warn ? "text-warn!" : ""}`}>
      {text}{warn && " (check)"}
    </span>
  );
}
