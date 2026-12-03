"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageSquare, Warning } from "@phosphor-icons/react";
import { shrinkImage } from "@/lib/image";

type State =
  | { name: "idle" }
  | { name: "working"; done: number; total: number }
  | { name: "result"; message: string; tone: "ok" | "warn" };

/** Screenshots go straight to the vision model: no background removal, people and context matter here. */
export function ReferenceUploader() {
  const router = useRouter();
  const [state, setState] = useState<State>({ name: "idle" });

  async function handleFiles(files: FileList) {
    const list = [...files];
    let saved = 0, duplicates = 0;
    const problems: string[] = [];

    for (let i = 0; i < list.length; i++) {
      setState({ name: "working", done: i, total: list.length });
      try {
        // Screenshots are tall: allow a bigger long side than clothing photos.
        const small = await shrinkImage(list[i], 1600, 0.85);
        const body = new FormData();
        body.append("image", small, "screenshot.jpg");
        const res = await fetch("/api/references", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
        saved += data.references.length;
        duplicates += data.duplicates.length;
      } catch (e) {
        problems.push(e instanceof Error ? e.message : String(e));
      }
    }

    const parts = [
      saved && `Saved ${saved} ${saved === 1 ? "outfit" : "outfits"}.`,
      duplicates && `Skipped ${duplicates} you already had.`,
      problems.length && problems[0] + (problems.length > 1 ? ` (+${problems.length - 1} more)` : ""),
    ].filter(Boolean);
    setState({ name: "result", message: parts.join(" ") || "Nothing saved.", tone: problems.length ? "warn" : "ok" });
    router.refresh();
  }

  const working = state.name === "working";
  return (
    <div className="flex flex-col gap-3">
      <label className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-line bg-surface p-5 transition-colors hover:border-accent ${working ? "pointer-events-none opacity-60" : ""}`}>
        <ImageSquare size={28} className="shrink-0 text-accent" />
        <span className="flex flex-col">
          <span className="font-medium">{working ? `Reading screenshot ${state.done + 1} of ${state.total}` : "Add screenshots"}</span>
          <span className="text-sm text-muted">One or several at once. Interface clutter is ignored.</span>
        </span>
        <input type="file" accept="image/*" multiple className="sr-only" disabled={working}
          onChange={(e) => e.target.files?.length && handleFiles(e.target.files)} />
      </label>
      {state.name === "result" && (
        <p className={`flex gap-2 text-sm ${state.tone === "warn" ? "text-warn" : "text-accent"}`}>
          {state.tone === "warn" && <Warning size={18} className="shrink-0" />}{state.message}
        </p>
      )}
    </div>
  );
}
