import { connection } from "next/server";
import { getStore, imageUrl } from "@/lib/store";
import { ReferenceUploader } from "./uploader";
import { ReferenceList, type ReferenceCard } from "./reference-list";

export default async function ReferencesPage() {
  await connection();
  const refs = await getStore().listReferences();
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
      {cards.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No inspo yet. Five or six screenshots already give the stylist a good read on your taste.</p>
      ) : (
        <ReferenceList cards={cards} />
      )}
    </main>
  );
}
