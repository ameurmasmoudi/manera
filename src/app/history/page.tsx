import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { toOutfitView } from "@/lib/stylist/outfit-view";
import { OutfitCard } from "@/components/outfit-card";
import { Bouton } from "@/components/bouton";

export default function HistoryPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-8 flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">History</h1>
        <p className="text-muted">Rate the outfits you tried. Every rating teaches the stylist your taste.</p>
      </header>
      <Suspense fallback={<HistorySkeleton />}>
        <History />
      </Suspense>
    </main>
  );
}

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

async function History() {
  await connection();
  const store = getStore();
  const [outfits, items, wears] = await Promise.all([store.listOutfits(40), store.listItems(), store.listWears(200)]);

  // Edited outfits only show their latest version.
  const replaced = new Set(outfits.map((o) => o.replaces).filter(Boolean));
  const shown = outfits.filter((o) => !replaced.has(o.id));
  if (shown.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line p-8 text-center">
        <Bouton size={190} className="-my-6" />
        <p className="font-display text-xl font-bold">No outfits yet.</p>
        <p className="max-w-md text-sm text-muted">Everything the stylist suggests lands here, so you can rate it after you wear it.</p>
        <Link href="/stylist" className="btn">Ask the stylist</Link>
      </div>
    );
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  const wornOn = new Map<string, string[]>();
  for (const w of wears) if (w.outfitId) wornOn.set(w.outfitId, [...(wornOn.get(w.outfitId) ?? []), w.wornOn]);

  const days = new Map<string, typeof shown>();
  for (const o of shown) {
    const day = o.createdAt.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), o]);
  }
  const unrated = shown.filter((o) => !o.feedback).length;

  // Two health numbers for the stylist: how inspo-driven it is, and how much of the wardrobe it uses.
  const last = shown.slice(0, 30);
  const fromInspo = last.filter((o) => o.method.inspiredBy).length;
  const used = new Set(last.flatMap((o) => o.itemIds).filter((id) => byId.get(id)?.tags.category !== "shoes"));
  const wearable = items.filter((i) => i.status !== "retired" && i.tags.category !== "shoes").length;

  return (
    <div className="flex flex-col gap-10">
      <p className="text-sm text-muted">
        Last {last.length}: {fromInspo} from your inspo · {used.size} of {wearable} pieces used (shoes not counted)
        {unrated > 0 && ` · ${unrated} not rated yet`}.
      </p>
      {[...days].map(([day, list]) => (
        <section key={day} className="flex flex-col gap-4">
          <h2 className="label">{dayLabel(list[0].createdAt)}</h2>
          {list.map((o) => (
            <OutfitCard key={o.id} outfit={toOutfitView(o, byId)} wornOn={wornOn.get(o.id)} />
          ))}
        </section>
      ))}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-surface" />)}
    </div>
  );
}
