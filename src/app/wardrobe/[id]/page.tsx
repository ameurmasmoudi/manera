import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getStore, imageUrl } from "@/lib/store";
import { ItemEditor } from "./item-editor";

export default async function ItemPage({ params }: PageProps<"/wardrobe/[id]">) {
  await connection();
  const { id } = await params;
  const item = await getStore().getItem(id);
  if (!item) notFound();

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6 md:py-10">
      <ItemEditor id={item.id} image={imageUrl(item.imageId)} initialTags={item.tags} initialFit={item.fitOnMe} initialStatus={item.status} />
    </main>
  );
}
