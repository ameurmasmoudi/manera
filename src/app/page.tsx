import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold">Manera</h1>
        <p className="text-neutral-500">Your personal stylist.</p>
      </div>
      <Link href="/add" className="btn self-start">Add an item</Link>
    </main>
  );
}
