import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { getStore, imageUrl } from "@/lib/store";
import { itemName } from "@/lib/items";
import { Bouton } from "@/components/bouton";
import { WardrobeGrid, type GridItem } from "./wardrobe-grid";

export default function WardrobePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-6 flex items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Wardrobe</h1>
        <Link href="/add" className="btn"><Plus size={16} weight="bold" />Add item</Link>
      </header>
      <Suspense fallback={<GridSkeleton />}>
        <Wardrobe />
      </Suspense>
    </main>
  );
}

async function Wardrobe() {
  await connection();
  const items = await getStore().listItems();
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line p-8 text-center">
        <Bouton state="laundry" size={200} className="-my-6" />
        <p className="font-display text-xl font-bold">Your wardrobe is empty.</p>
        <p className="max-w-md text-sm text-muted">
          Ten items is enough for the stylist to start: a few tops, two bottoms, your shoes, one jacket.
          Each photo takes about a minute.
        </p>
        <Link href="/add" className="btn mt-2">Add your first item</Link>
      </div>
    );
  }
  const gridItems: GridItem[] = items.map((i) => ({
    id: i.id,
    name: itemName(i.tags),
    category: i.tags.category,
    status: i.status,
    image: imageUrl(i.imageId),
  }));
  return <WardrobeGrid items={gridItems} />;
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-surface" />)}
    </div>
  );
}
