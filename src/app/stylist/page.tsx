import { Suspense } from "react";
import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { StylistChat } from "./stylist-chat";

export default function StylistPage() {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <StylistData />
    </Suspense>
  );
}

async function StylistData() {
  await connection();
  const items = await getStore().listItems();
  return <StylistChat availableCount={items.filter((i) => i.status === "available").length} />;
}
