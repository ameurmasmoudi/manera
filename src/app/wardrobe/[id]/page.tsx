import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getStore, imageUrl } from "@/lib/store";
import { ItemEditor } from "./item-editor";

export default function ItemPage({ params }: PageProps<"/wardrobe/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6 md:py-10">
      <Suspense fallback={<div className="aspect-[3/4] max-w-sm animate-pulse rounded-2xl bg-surface" />}>
        <Item params={params} />
      </Suspense>
    </main>
  );
}

async function Item({ params }: { params: PageProps<"/wardrobe/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const item = await getStore().getItem(id);
  if (!item) notFound();
  return <ItemEditor id={item.id} image={imageUrl(item.imageId)} initialTags={item.tags} initialFit={item.fitOnMe} initialStatus={item.status} initialNickname={item.nickname ?? ""} />;
}
