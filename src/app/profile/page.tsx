import { Suspense } from "react";
import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { FIRST_UPDATE_AT, UPDATE_EVERY } from "@/lib/taste/evidence";
import { ProfileForm } from "./profile-form";
import { TasteSection } from "./taste-section";

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 md:py-10">
      <header className="mb-8 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Profile</h1>
        <p className="text-sm text-muted">What the stylist knows about you, besides your clothes.</p>
      </header>
      <Suspense fallback={<FormSkeleton />}>
        <ProfileData />
      </Suspense>
    </main>
  );
}

// The header above is a static shell that shows instantly; this part streams in with live data.
async function ProfileData() {
  await connection();
  const store = getStore();
  const [profile, versions] = await Promise.all([store.getProfile(), store.listTasteVersions(20)]);
  const lastAi = versions.find((v) => v.source === "ai");
  const pending = await store.countSignalsSince(lastAi?.createdAt ?? null);
  return (
    <div className="flex flex-col gap-10">
      <ProfileForm initial={profile} />
      <TasteSection initial={{ versions, pending, updateAt: lastAi ? UPDATE_EVERY : FIRST_UPDATE_AT }} />
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="h-4 w-40 animate-pulse rounded-full bg-line" />
          <div className="h-10 animate-pulse rounded-xl bg-surface" />
        </div>
      ))}
    </div>
  );
}
