"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Warning } from "@phosphor-icons/react";
import { cutOut, onWhite, shrinkImage } from "@/lib/image";
import { CATEGORIES, CUTS, FIT_ON_ME, MATERIALS, PATTERNS, TEXTURES, type TaggedItem } from "@/lib/tag-schema";
import { FitPicker, Scale, SeasonPicker, Select, TextField } from "@/components/tag-fields";

type Fit = (typeof FIT_ON_ME)[number];
type Step =
  | { name: "pick" }
  | { name: "working"; label: string; progress?: number }
  | { name: "review"; tags: TaggedItem; fitOnMe: Fit }
  | { name: "error"; message: string };

const BG_LABEL = "Removing the background. The first time downloads the model (about 40 MB).";

export default function AddItemPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function handleFile(file: File) {
    try {
      setStep({ name: "working", label: "Shrinking the photo" });
      const small = await shrinkImage(file);

      let display: Blob = small;
      let forModel: Blob = small;
      if (removeBg) {
        setStep({ name: "working", label: BG_LABEL, progress: 0 });
        display = await cutOut(small, (p) => setStep({ name: "working", label: BG_LABEL, progress: p }));
        forModel = await onWhite(display);
      }
      setPhoto(display);
      setPreview(URL.createObjectURL(display));

      setStep({ name: "working", label: "Gemini is tagging the item" });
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

  async function save(tags: TaggedItem, fitOnMe: Fit) {
    if (!photo) return;
    setSaving(true);
    try {
      const body = new FormData();
      body.append("image", photo, photo.type === "image/png" ? "item.png" : "item.jpg");
      body.append("tags", JSON.stringify(tags));
      body.append("fitOnMe", fitOnMe);
      const res = await fetch("/api/items", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Saving failed (${res.status})`);
      router.push("/wardrobe");
      router.refresh();
    } catch (e) {
      setSaving(false);
      setStep({ name: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 md:py-10">
      <header className="mb-8 flex items-center gap-3">
        <Link href="/wardrobe" className="btn-ghost px-2.5!" aria-label="Back to wardrobe"><ArrowLeft size={18} /></Link>
        <h1 className="text-2xl font-semibold tracking-tight">Add an item</h1>
      </header>

      {step.name === "pick" && (
        <section className="flex flex-col gap-4">
          <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface text-muted transition-colors hover:border-ink hover:text-ink">
            <Camera size={32} />
            <span className="text-base font-medium text-ink">Take or choose a photo</span>
            <span className="text-sm">One item, laid flat or on a hanger</span>
            <input type="file" accept="image/*" capture="environment" className="sr-only"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} className="accent-[var(--accent)]" />
            Remove the background (runs on your device)
          </label>
        </section>
      )}

      {step.name === "working" && (
        <section className="flex flex-col items-center gap-4 py-8 text-center">
          {preview
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimize
            ? <img src={preview} alt="" className="max-h-64 rounded-2xl object-contain" />
            : <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-surface" />}
          <p className="max-w-sm text-sm text-muted">{step.label}</p>
          {step.progress !== undefined && (
            <div className="h-1 w-48 overflow-hidden rounded-full bg-line">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(step.progress * 100)}%` }} />
            </div>
          )}
        </section>
      )}

      {step.name === "error" && (
        <section className="flex flex-col items-start gap-4">
          <p className="flex gap-2 rounded-2xl bg-warn-soft p-4 text-sm text-warn"><Warning size={18} className="shrink-0" />{step.message}</p>
          <button className="btn" onClick={() => setStep({ name: "pick" })}>Try again</button>
        </section>
      )}

      {step.name === "review" && (
        <Review
          preview={preview}
          tags={step.tags}
          fitOnMe={step.fitOnMe}
          saving={saving}
          onChange={(tags, fitOnMe) => setStep({ name: "review", tags, fitOnMe })}
          onSave={() => save(step.tags, step.fitOnMe)}
        />
      )}
    </main>
  );
}

function Review({ preview, tags, fitOnMe, saving, onChange, onSave }: {
  preview: string | null;
  tags: TaggedItem;
  fitOnMe: Fit;
  saving: boolean;
  onChange: (tags: TaggedItem, fitOnMe: Fit) => void;
  onSave: () => void;
}) {
  const set = <K extends keyof TaggedItem>(key: K, value: TaggedItem[K]) => onChange({ ...tags, [key]: value }, fitOnMe);
  const unsure = (field: string) => tags.uncertain_fields.includes(field);

  return (
    <section className="flex flex-col gap-8">
      <div className="grid grid-cols-[8rem_1fr] gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimize */}
        {preview && <img src={preview} alt="" className="aspect-[3/4] w-full rounded-2xl bg-surface object-contain" />}
        <div className="flex flex-col gap-2">
          <p className="text-lg font-medium capitalize">{tags.colors[0]?.name} {tags.subcategory}</p>
          <div className="flex gap-1.5">
            {tags.colors.map((c) => (
              <span key={c.hex + c.role} title={`${c.name}, ${c.role}`} className="h-5 w-5 rounded-full shadow-[0_0_0_1px_var(--line)]" style={{ background: c.hex }} />
            ))}
          </div>
          <p className="text-sm leading-relaxed text-muted">{tags.description}</p>
        </div>
      </div>

      <FitPicker value={fitOnMe} guess={tags.fit_on_me_guess} onChange={(f) => onChange(tags, f)} />

      {tags.uncertain_fields.length > 0 && (
        <p className="rounded-2xl bg-warn-soft p-4 text-sm text-warn">
          Gemini wasn&apos;t sure about: {tags.uncertain_fields.join(", ")}. Check those first.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Category" value={tags.category} options={CATEGORIES} warn={unsure("category")} onChange={(v) => set("category", v)} />
        <TextField label="Type" value={tags.subcategory} warn={unsure("subcategory")} onChange={(v) => set("subcategory", v)} />
        <Select label="Cut" value={tags.cut} options={CUTS} warn={unsure("cut")} onChange={(v) => set("cut", v)} />
        <Select label="Material" value={tags.material} options={MATERIALS} warn={unsure("material")} onChange={(v) => set("material", v)} />
        <Select label="Pattern" value={tags.pattern} options={PATTERNS} warn={unsure("pattern")} onChange={(v) => set("pattern", v)} />
        <Select label="Texture" value={tags.texture} options={TEXTURES} warn={unsure("texture")} onChange={(v) => set("texture", v)} />
        <Scale label="Formality" value={tags.formality} hint={["gym", "black tie"]} warn={unsure("formality")} onChange={(v) => set("formality", v)} />
        <Scale label="Warmth" value={tags.warmth} hint={["summer", "deep winter"]} warn={unsure("warmth")} onChange={(v) => set("warmth", v)} />
      </div>

      <SeasonPicker value={tags.seasons} onChange={(v) => set("seasons", v)} />

      {Object.keys(tags.attributes).length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="label">Details</span>
          <p className="text-sm">{Object.entries(tags.attributes).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(", ")}</p>
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="label">Description</span>
        <textarea value={tags.description} onChange={(e) => set("description", e.target.value)} rows={3} className="field leading-relaxed" />
      </label>

      <button className="btn w-full" onClick={onSave} disabled={saving || tags.seasons.length === 0}>
        {saving ? "Saving" : "Save to wardrobe"}
      </button>
    </section>
  );
}
