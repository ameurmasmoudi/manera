"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Trash } from "@phosphor-icons/react";
import { CATEGORIES, CUTS, MATERIALS, PATTERNS, TEXTURES, type FIT_ON_ME, type TaggedItem } from "@/lib/tag-schema";
import { ITEM_STATUSES, type ItemStatus } from "@/lib/store/types";
import { itemName } from "@/lib/items";
import { FitPicker, Scale, SeasonPicker, Select, TextField } from "@/components/tag-fields";

type Fit = (typeof FIT_ON_ME)[number];

const STATUS_HELP: Record<ItemStatus, string> = {
  available: "In the closet, ready to wear.",
  laundry: "In the wash. The stylist skips it until you tap Laundry done.",
  lent: "Someone borrowed it.",
  repair: "Needs fixing.",
  stored: "Packed away for another season.",
  retired: "Gone for good. Kept for history only.",
};

export function ItemEditor({ id, image, initialTags, initialFit, initialStatus, initialNickname }: {
  id: string; image: string; initialTags: TaggedItem; initialFit: Fit; initialStatus: ItemStatus; initialNickname: string;
}) {
  const router = useRouter();
  const [tags, setTags] = useState(initialTags);
  const [fitOnMe, setFitOnMe] = useState(initialFit);
  const [status, setStatus] = useState(initialStatus);
  const [nickname, setNickname] = useState(initialNickname);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // What's saved on the server right now, to know if there are unsaved changes.
  const [base, setBase] = useState({ tags: initialTags, fitOnMe: initialFit, status: initialStatus, nickname: initialNickname });
  const dirty = tags !== base.tags || fitOnMe !== base.fitOnMe || status !== base.status || nickname.trim() !== base.nickname.trim();
  const set = <K extends keyof TaggedItem>(key: K, value: TaggedItem[K]) => setTags({ ...tags, [key]: value });

  async function save() {
    setState("saving");
    const res = await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // Only send tags if they changed: editing tags re-computes the embedding.
      body: JSON.stringify({
        status, fitOnMe,
        ...(tags !== base.tags ? { tags } : {}),
        ...(nickname.trim() !== base.nickname.trim() ? { nickname: nickname.trim() } : {}),
      }),
    });
    if (res.ok) setBase({ tags, fitOnMe, status, nickname });
    setState(res.ok ? "saved" : "error");
    router.refresh();
  }

  async function remove() {
    if (!confirm(`Delete the ${itemName(tags)}? This can't be undone.`)) return;
    await fetch(`/api/items/${id}`, { method: "DELETE" });
    router.push("/wardrobe");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center gap-3">
        <Link href="/wardrobe" className="btn-ghost px-2.5!" aria-label="Back to wardrobe"><ArrowLeft size={18} /></Link>
        <h1 className="text-2xl font-semibold capitalize tracking-tight">{itemName(tags)}</h1>
      </header>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[2fr_3fr]">
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface md:sticky md:top-24 md:self-start">
          <Image src={image} alt={itemName(tags)} fill unoptimized sizes="(min-width: 768px) 40vw, 100vw" className="object-contain p-6" priority />
        </div>

        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Status</span>
            <div className="flex flex-wrap gap-2">
              {ITEM_STATUSES.map((s) => (
                <button key={s} type="button" aria-pressed={s === status} onClick={() => setStatus(s)} className={`chip capitalize ${s === status ? "chip-on" : ""}`}>{s}</button>
              ))}
            </div>
            <p className="text-xs text-muted">{STATUS_HELP[status]}</p>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="label">Nickname <span className="font-normal text-muted">(optional)</span></span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={60} placeholder="e.g. wedding blazer, the one from my sister" className="field" />
            <span className="text-xs text-muted">Only if you call it something. The stylist understands it when you use it.</span>
          </label>

          <FitPicker value={fitOnMe} onChange={setFitOnMe} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Category" value={tags.category} options={CATEGORIES} onChange={(v) => set("category", v)} />
            <TextField label="Type" value={tags.subcategory} onChange={(v) => set("subcategory", v)} />
            <Select label="Cut" value={tags.cut} options={CUTS} onChange={(v) => set("cut", v)} />
            <Select label="Material" value={tags.material} options={MATERIALS} onChange={(v) => set("material", v)} />
            <Select label="Pattern" value={tags.pattern} options={PATTERNS} onChange={(v) => set("pattern", v)} />
            <Select label="Texture" value={tags.texture} options={TEXTURES} onChange={(v) => set("texture", v)} />
            <Scale label="Formality" value={tags.formality} hint={["gym", "black tie"]} onChange={(v) => set("formality", v)} />
            <Scale label="Warmth" value={tags.warmth} hint={["summer", "deep winter"]} onChange={(v) => set("warmth", v)} />
          </div>

          <SeasonPicker value={tags.seasons} onChange={(v) => set("seasons", v)} />

          <label className="flex flex-col gap-1.5">
            <span className="label">Description</span>
            <textarea value={tags.description} onChange={(e) => set("description", e.target.value)} rows={3} className="field leading-relaxed" />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn" onClick={save} disabled={!dirty || state === "saving" || tags.seasons.length === 0}>
              {state === "saving" ? "Saving" : "Save changes"}
            </button>
            {state === "saved" && !dirty && <span className="text-sm text-accent">Saved</span>}
            {state === "error" && <span className="text-sm text-danger">Saving failed. Try again.</span>}
            <button className="btn-ghost ml-auto text-danger!" onClick={remove}><Trash size={16} />Delete</button>
          </div>
        </div>
      </div>
    </div>
  );
}
