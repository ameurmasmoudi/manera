"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { cutOut, onWhite, shrinkImage } from "@/lib/image";
import {
  CATEGORIES, CUTS, FIT_ON_ME, MATERIALS, PATTERNS, SEASONS, TEXTURES,
  type TaggedItem,
} from "@/lib/tag-schema";

type Step =
  | { name: "pick" }
  | { name: "working"; label: string; progress?: number }
  | { name: "review"; tags: TaggedItem; fitOnMe: (typeof FIT_ON_ME)[number] }
  | { name: "done"; tags: TaggedItem; fitOnMe: string }
  | { name: "error"; message: string };

export default function AddItemPage() {
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [preview, setPreview] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(true);

  // Free the object URL when the preview changes or the page unmounts.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function handleFile(file: File) {
    try {
      setStep({ name: "working", label: "Shrinking photo…" });
      const small = await shrinkImage(file);

      let display: Blob = small;
      let forModel: Blob = small;
      if (removeBg) {
        setStep({ name: "working", label: "Removing background (first time downloads the model)…", progress: 0 });
        const cutout = await cutOut(small, (p) =>
          setStep({ name: "working", label: "Removing background (first time downloads the model)…", progress: p }),
        );
        display = cutout;
        forModel = await onWhite(cutout);
      }
      setPreview(URL.createObjectURL(display));

      setStep({ name: "working", label: "Gemini is tagging…" });
      const body = new FormData();
      body.append("image", forModel, "item.jpg");
      const res = await fetch("/api/tag", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);

      const tags = data.tags as TaggedItem;
      setStep({ name: "review", tags, fitOnMe: tags.fit_on_me_guess });
    } catch (e) {
      setStep({ name: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl p-4 sm:p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Add an item</h1>
        <Link href="/" className="text-sm text-neutral-500 hover:underline">Home</Link>
      </header>

      {step.name === "pick" && (
        <section className="space-y-4">
          <label className="flex h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-neutral-500 dark:border-neutral-700">
            <span className="text-base font-medium">Take or choose a photo</span>
            <span className="text-sm">One item, laid flat or on a hanger</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
            Remove background
          </label>
        </section>
      )}

      {step.name === "working" && (
        <section className="space-y-3 py-10 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimize */}
          {preview && <img src={preview} alt="" className="mx-auto max-h-64 object-contain" />}
          <p className="text-sm text-neutral-500">{step.label}</p>
          {step.progress !== undefined && (
            <div className="mx-auto h-1.5 w-48 overflow-hidden rounded bg-neutral-200 dark:bg-neutral-800">
              <div className="h-full bg-neutral-800 dark:bg-neutral-200" style={{ width: `${Math.round(step.progress * 100)}%` }} />
            </div>
          )}
        </section>
      )}

      {step.name === "error" && (
        <section className="space-y-4">
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{step.message}</p>
          <button className="btn" onClick={() => setStep({ name: "pick" })}>Try again</button>
        </section>
      )}

      {step.name === "review" && (
        <Review
          preview={preview}
          tags={step.tags}
          fitOnMe={step.fitOnMe}
          onChange={(tags, fitOnMe) => setStep({ name: "review", tags, fitOnMe })}
          onDone={() => setStep({ name: "done", tags: step.tags, fitOnMe: step.fitOnMe })}
        />
      )}

      {step.name === "done" && (
        <section className="space-y-4">
          <p className="text-sm text-neutral-500">
            Saving to the database comes next. For now, here is exactly what would be stored:
          </p>
          <pre className="max-h-96 overflow-auto rounded-lg bg-neutral-100 p-3 text-xs dark:bg-neutral-900">
            {JSON.stringify({ ...step.tags, fit_on_me: step.fitOnMe }, null, 2)}
          </pre>
          <button className="btn" onClick={() => { setPreview(null); setStep({ name: "pick" }); }}>
            Add another
          </button>
        </section>
      )}
    </main>
  );
}

function Review({
  preview, tags, fitOnMe, onChange, onDone,
}: {
  preview: string | null;
  tags: TaggedItem;
  fitOnMe: (typeof FIT_ON_ME)[number];
  onChange: (tags: TaggedItem, fitOnMe: (typeof FIT_ON_ME)[number]) => void;
  onDone: () => void;
}) {
  const set = <K extends keyof TaggedItem>(key: K, value: TaggedItem[K]) => onChange({ ...tags, [key]: value }, fitOnMe);
  const unsure = (field: string) => tags.uncertain_fields.includes(field);

  return (
    <section className="space-y-6">
      <div className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimize */}
        {preview && <img src={preview} alt="" className="h-40 w-32 rounded-lg bg-neutral-100 object-contain dark:bg-neutral-900" />}
        <div className="space-y-2">
          <p className="text-lg font-medium capitalize">{tags.colors[0]?.name} {tags.subcategory}</p>
          <div className="flex gap-1.5">
            {tags.colors.map((c) => (
              <span key={c.hex + c.role} title={`${c.name} (${c.role}) ${c.hex}`}
                className="h-6 w-6 rounded-full border border-neutral-300" style={{ background: c.hex }} />
            ))}
          </div>
          <p className="text-sm text-neutral-500">{tags.description}</p>
        </div>
      </div>

      {/* The one tap that matters most: the photo shows the cut, only you know the fit. */}
      <div className="space-y-2">
        <p className="text-sm font-medium">How does it fit <em>you</em>?</p>
        <div className="grid grid-cols-4 gap-2">
          {FIT_ON_ME.map((f) => (
            <button key={f} onClick={() => onChange(tags, f)}
              className={`rounded-lg border px-2 py-2 text-sm capitalize ${f === fitOnMe
                ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-black"
                : "border-neutral-300 dark:border-neutral-700"}`}>
              {f}
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">Pre-filled with Gemini&apos;s guess ({tags.fit_on_me_guess}).</p>
      </div>

      {tags.uncertain_fields.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Gemini wasn&apos;t sure about: {tags.uncertain_fields.join(", ")}. Check those first.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Select label="Category" value={tags.category} options={CATEGORIES} warn={unsure("category")} onChange={(v) => set("category", v)} />
        <Text label="Type" value={tags.subcategory} warn={unsure("subcategory")} onChange={(v) => set("subcategory", v)} />
        <Select label="Cut" value={tags.cut} options={CUTS} warn={unsure("cut")} onChange={(v) => set("cut", v)} />
        <Select label="Material" value={tags.material} options={MATERIALS} warn={unsure("material")} onChange={(v) => set("material", v)} />
        <Select label="Pattern" value={tags.pattern} options={PATTERNS} warn={unsure("pattern")} onChange={(v) => set("pattern", v)} />
        <Select label="Texture" value={tags.texture} options={TEXTURES} warn={unsure("texture")} onChange={(v) => set("texture", v)} />
        <Scale label="Formality" value={tags.formality} warn={unsure("formality")} onChange={(v) => set("formality", v)} />
        <Scale label="Warmth" value={tags.warmth} warn={unsure("warmth")} onChange={(v) => set("warmth", v)} />
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium text-neutral-500">Seasons</p>
        <div className="flex gap-2">
          {SEASONS.map((s) => {
            const on = tags.seasons.includes(s);
            return (
              <button key={s} onClick={() => set("seasons", on ? tags.seasons.filter((x) => x !== s) : [...tags.seasons, s])}
                className={`rounded-full border px-3 py-1 text-sm capitalize ${on ? "border-neutral-900 dark:border-white" : "border-neutral-300 text-neutral-400 dark:border-neutral-700"}`}>
                {s}
              </button>
            );
          })}
        </div>
      </div>

      {Object.keys(tags.attributes).length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-neutral-500">Details</p>
          <p className="text-sm">
            {Object.entries(tags.attributes).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ")}
          </p>
        </div>
      )}

      <label className="block space-y-1">
        <span className="text-xs font-medium text-neutral-500">Description</span>
        <textarea value={tags.description} onChange={(e) => set("description", e.target.value)} rows={3}
          className="w-full rounded-lg border border-neutral-300 bg-transparent p-2 text-sm dark:border-neutral-700" />
      </label>

      <button className="btn w-full" onClick={onDone}>Looks good</button>
    </section>
  );
}

function Select<T extends string>({ label, value, options, warn, onChange }: {
  label: string; value: T; options: readonly T[]; warn?: boolean; onChange: (v: T) => void;
}) {
  return (
    <label className="space-y-1">
      <span className={`text-xs font-medium ${warn ? "text-amber-600" : "text-neutral-500"}`}>{label}{warn && " ?"}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}
        className="w-full rounded-lg border border-neutral-300 bg-transparent p-2 text-sm capitalize dark:border-neutral-700">
        {options.map((o) => <option key={o} value={o}>{o.replace(/_/g, " ")}</option>)}
      </select>
    </label>
  );
}

function Text({ label, value, warn, onChange }: { label: string; value: string; warn?: boolean; onChange: (v: string) => void }) {
  return (
    <label className="space-y-1">
      <span className={`text-xs font-medium ${warn ? "text-amber-600" : "text-neutral-500"}`}>{label}{warn && " ?"}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-neutral-300 bg-transparent p-2 text-sm dark:border-neutral-700" />
    </label>
  );
}

function Scale({ label, value, warn, onChange }: { label: string; value: number; warn?: boolean; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1">
      <span className={`text-xs font-medium ${warn ? "text-amber-600" : "text-neutral-500"}`}>{label}{warn && " ?"}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => onChange(n)}
            className={`h-9 flex-1 rounded-md border text-sm ${n === value
              ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-black"
              : "border-neutral-300 dark:border-neutral-700"}`}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
