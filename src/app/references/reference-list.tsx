"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { X } from "@phosphor-icons/react";

export type ReferenceCard = {
  id: string;
  image: string;
  who: string;
  annotation: string;
  keyPieces: string[];
  vibe: string[];
  formality: number;
  /** The screenshot had several outfits: show which person this one is. */
  multiple: boolean;
};

const FORMALITY = ["", "lounge", "casual", "smart casual", "business", "formal"];

export function ReferenceList({ cards }: { cards: ReferenceCard[] }) {
  const router = useRouter();

  async function remove(id: string) {
    await fetch(`/api/references/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <ul className="mt-8 columns-1 gap-4 sm:columns-2 lg:columns-3">
      {cards.map((c) => (
        <li key={c.id} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="relative aspect-[4/5] bg-bg">
            <Image src={c.image} alt={c.annotation} fill unoptimized sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
            <button onClick={() => remove(c.id)} aria-label="Delete this reference"
              className="absolute right-2 top-2 rounded-full bg-bg/85 p-1.5 text-muted backdrop-blur transition-colors hover:text-ink">
              <X size={14} weight="bold" />
            </button>
          </div>
          <div className="flex flex-col gap-3 p-4">
            {c.multiple && <span className="text-xs text-muted capitalize">{c.who}</span>}
            <p className="text-sm leading-relaxed">{c.annotation}</p>
            <div className="flex flex-wrap gap-1.5">
              {c.vibe.map((v) => <span key={v} className="chip py-0.5! text-xs!">{v}</span>)}
              <span className="chip py-0.5! text-xs!">{FORMALITY[c.formality]}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
