"use client";

import Image from "next/image";
import { ImagesSquare, Lightning, Warning } from "@phosphor-icons/react";
import type { OutfitView } from "@/lib/stylist/outfit-view";
import type { OutfitFeedback } from "@/lib/store/types";
import { OutfitFeedbackBar } from "./outfit-feedback";

/** How an outfit reads at a glance: pieces first, then why it works, then the user's reaction. */
export function OutfitCard({ outfit, replaced, feedback, wornOn }: {
  outfit: OutfitView;
  /** Dimmed when a follow-up edit replaced it; it can't be rated then. */
  replaced?: boolean;
  /** Overrides outfit.feedback, e.g. when the stylist recorded a reaction from the chat. */
  feedback?: OutfitFeedback | null;
  /** Dates it was logged as worn (history page). */
  wornOn?: string[];
}) {
  return (
    <article className={`overflow-hidden rounded-2xl border border-line bg-surface transition-opacity ${replaced ? "opacity-45" : ""}`}>
      <div className="grid grid-cols-3 gap-px bg-line sm:grid-cols-4">
        {outfit.items.map((item) => (
          <div key={item.id} className="relative aspect-[3/4] bg-surface">
            <Image src={item.image} alt={item.name} fill unoptimized sizes="160px" className="object-contain p-2" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium">{outfit.title}</h3>
          {outfit.stretch && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">
              <Lightning size={12} weight="fill" />Stretch
            </span>
          )}
          {outfit.inspired_by && (
            <span className="inline-flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-xs text-muted shadow-[0_0_0_1px_var(--line)]">
              <ImagesSquare size={12} />From your inspo
            </span>
          )}
          {replaced && <span className="text-xs text-muted">Replaced below</span>}
        </div>
        <p className="text-sm capitalize text-muted">{outfit.items.map((i) => i.name).join(", ")}</p>
        <p className="text-sm leading-relaxed">{outfit.reasoning}</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="chip py-0.5! text-xs!">{outfit.method.color}</span>
          <span className="chip py-0.5! text-xs!">{outfit.method.silhouette}</span>
        </div>
        {outfit.missing && (
          <p className="flex gap-2 rounded-xl bg-warn-soft p-3 text-sm text-warn">
            <Warning size={16} className="mt-0.5 shrink-0" />
            <span>Missing: {outfit.missing}.{outfit.workaround && ` ${outfit.workaround}`}</span>
          </p>
        )}
      </div>
      {!replaced && (
        <OutfitFeedbackBar
          outfitId={outfit.outfit_id}
          feedback={feedback === undefined ? outfit.feedback : feedback}
          wornOn={wornOn ?? []}
        />
      )}
    </article>
  );
}

export function OutfitSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Building an outfit">
      <div className="grid grid-cols-3 gap-px bg-line sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`aspect-[3/4] animate-pulse bg-surface ${i === 3 ? "hidden sm:block" : ""}`} />)}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <div className="h-4 w-40 animate-pulse rounded-full bg-line" />
        <div className="h-3 w-64 animate-pulse rounded-full bg-line" />
      </div>
    </div>
  );
}
