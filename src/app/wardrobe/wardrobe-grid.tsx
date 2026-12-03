"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WashingMachine } from "@phosphor-icons/react";
import type { ItemStatus } from "@/lib/store/types";

export type GridItem = { id: string; name: string; category: string; status: ItemStatus; image: string };

const CATEGORY_ORDER = ["top", "bottom", "outerwear", "full_body", "shoes", "accessory"];

export function WardrobeGrid({ items }: { items: GridItem[] }) {
  const router = useRouter();
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const categories = useMemo(
    () => CATEGORY_ORDER.filter((c) => items.some((i) => i.category === c)),
    [items],
  );
  const inLaundry = items.filter((i) => i.status === "laundry").length;
  const shown = category ? items.filter((i) => i.category === category) : items;

  async function laundryDone() {
    setBusy(true);
    await fetch("/api/items/laundry-done", { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <button className={`chip ${category === null ? "chip-on" : ""}`} onClick={() => setCategory(null)}>All</button>
        {categories.map((c) => (
          <button key={c} className={`chip capitalize ${category === c ? "chip-on" : ""}`} onClick={() => setCategory(c)}>
            {c.replace("_", " ")}
          </button>
        ))}
        {inLaundry > 0 && (
          <button className="btn-ghost ml-auto" onClick={laundryDone} disabled={busy}>
            <WashingMachine size={16} />Laundry done ({inLaundry})
          </button>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((item) => (
          <li key={item.id}>
            <Link href={`/wardrobe/${item.id}`} className="group flex flex-col gap-2">
              <div className="relative aspect-[3/4] rounded-2xl bg-surface/60 transition-transform duration-300 group-hover:-rotate-1 group-hover:scale-[1.02]">
                <Image src={item.image} alt={item.name} fill unoptimized sizes="(min-width: 1024px) 25vw, 50vw"
                  className={`cutout object-contain p-4 ${item.status !== "available" ? "opacity-40" : ""}`} />
                {item.status !== "available" && (
                  <span className="absolute left-2 top-2 rounded-full bg-paper-ink/85 px-2 py-0.5 text-[11px] capitalize text-paper">{item.status}</span>
                )}
              </div>
              <span className="text-sm font-medium capitalize">{item.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
