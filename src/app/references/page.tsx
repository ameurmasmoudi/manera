import { Suspense } from "react";
import { connection } from "next/server";
import { getStore, imageUrl } from "@/lib/store";
import { ReferenceUploader } from "./uploader";
import { ReferenceList, type ReferenceCard } from "./reference-list";

export default function ReferencesPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-6 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Inspo</h1>
        <p className="max-w-lg text-sm text-muted">
          Screenshots of outfits you like, from any app. They show the stylist what you want to look like,
          not just what you own.
        </p>
      </header>
      <ReferenceUploader />
      <Suspense fallback={<ListSkeleton />}>
        <References />
      </Suspense>
    </main>
  );
}

async function References() {
  await connection();
  const refs = await getStore().listReferences();
  if (refs.length === 0) {
    return <p className="mt-8 text-sm text-muted">No inspo yet. Five or six screenshots already give the stylist a good read on your taste.</p>;
  }
  const cards: ReferenceCard[] = refs.map((r) => ({
    id: r.id,
    image: imageUrl(r.imageId),
    who: r.who,
    annotation: r.annotation,
    keyPieces: r.keyPieces,
    vibe: r.vibe,
    formality: r.formality,
    multiple: refs.filter((x) => x.screenshotId === r.screenshotId).length > 1,
  }));
  return <ReferenceList cards={cards} />;
}

function ListSkeleton() {
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-surface" />)}
    </div>
  );
}
