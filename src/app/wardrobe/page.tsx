import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { getStore, imageUrl } from "@/lib/store";
import { itemName } from "@/lib/items";
import { WardrobeGrid, type GridItem } from "./wardrobe-grid";

export default async function WardrobePage() {
  await connection(); // always read fresh data, never prerender at build time
  const items = await getStore().listItems();
  const gridItems: GridItem[] = items.map((i) => ({
    id: i.id,
    name: itemName(i.tags),
    category: i.tags.category,
    status: i.status,
    image: imageUrl(i.imageId),
  }));

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Wardrobe</h1>
          <p className="mt-1 text-sm text-muted">
            {items.length === 0 ? "Nothing here yet." : `${items.length} ${items.length === 1 ? "item" : "items"}`}
          </p>
        </div>
        <Link href="/add" className="btn"><Plus size={16} weight="bold" />Add item</Link>
      </header>
      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line p-8">
          <p className="font-medium">Start with the clothes you wear most.</p>
          <p className="max-w-md text-sm text-muted">
            Ten items is enough for the stylist to start: a few tops, two bottoms, your shoes, one jacket.
            Each photo takes about a minute.
          </p>
        </div>
      ) : (
        <WardrobeGrid items={gridItems} />
      )}
    </main>
  );
}
