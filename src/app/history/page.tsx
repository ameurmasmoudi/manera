import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getHistory } from "@/lib/history";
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
  const { days, stats } = await getHistory();
  if (days.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line p-8 text-center">
        <Bouton size={190} className="-my-6" />
        <p className="font-display text-xl font-bold">No outfits yet.</p>
        <p className="max-w-md text-sm text-muted">Everything the stylist suggests lands here, so you can rate it after you wear it.</p>
        <Link href="/stylist" className="btn">Ask the stylist</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <p className="text-sm text-muted">
        Last {stats.last}: {stats.fromInspo} from your inspo · {stats.used} of {stats.wearable} pieces used (shoes not counted)
        {stats.unrated > 0 && ` · ${stats.unrated} not rated yet`}.
      </p>
      {days.map(({ day, outfits }) => (
        <section key={day} className="flex flex-col gap-4">
          <h2 className="label">{dayLabel(outfits[0].created_at)}</h2>
          {outfits.map((o) => (
            <OutfitCard key={o.outfit_id} outfit={o} wornOn={o.worn_on} />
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
