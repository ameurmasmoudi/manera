"use client";

import { useEffect, useState } from "react";
import { MapPin, X } from "@phosphor-icons/react";
import { COLD_OFFSETS, type Profile } from "@/lib/store/types";

type Place = { label: string; lat: number; lon: number };

export function ProfileForm({ initial }: { initial: Profile }) {
  const [styleLine, setStyleLine] = useState(initial.styleLine);
  const [bodyNotes, setBodyNotes] = useState(initial.bodyNotes);
  const [location, setLocation] = useState<Place | null>(initial.location);
  const [coldOffset, setColdOffset] = useState(initial.coldOffset ?? 0);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Search cities as the user types (debounced).
  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      setPlaces((await res.json()).results ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  async function save() {
    setState("saving");
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ styleLine, bodyNotes, location, coldOffset }),
    });
    setState(res.ok ? "saved" : "error");
  }

  return (
    <form className="flex flex-col gap-8" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Your style in one line</span>
        <input value={styleLine} onChange={(e) => { setStyleLine(e.target.value); setState("idle"); }} maxLength={300}
          placeholder="e.g. relaxed and clean, earth tones, nothing flashy" className="field" />
        <span className="text-xs text-muted">A starting point. Your picks, ratings and inspo refine it over time.</span>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Body and fit notes</span>
        <textarea value={bodyNotes} onChange={(e) => { setBodyNotes(e.target.value); setState("idle"); }} maxLength={600} rows={3}
          placeholder="e.g. 1.80 m, broad shoulders, prefer roomy trousers" className="field leading-relaxed" />
        <span className="text-xs text-muted">Optional. Helps with proportions and how cuts sit on you.</span>
      </label>

      <div className="flex flex-col gap-1.5" role="group" aria-labelledby="cold-label">
        <span id="cold-label" className="text-sm font-medium">How do you feel the cold?</span>
        <div className="flex flex-wrap gap-1.5">
          {COLD_OFFSETS.map((o) => (
            <button key={o.value} type="button" aria-pressed={coldOffset === o.value}
              onClick={() => { setColdOffset(o.value); setState("idle"); }}
              className={`chip ${coldOffset === o.value ? "chip-on" : "hover:text-ink"}`}>
              {o.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">
          {coldOffset === 0
            ? "The stylist dresses you for the forecast."
            : `The stylist dresses you as if it were ${Math.abs(coldOffset)}°C ${coldOffset > 0 ? "warmer" : "colder"} than the forecast${coldOffset > 0 ? ", but still brings a jacket when it's actually cool" : ""}.`}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">City for weather</span>
        {location ? (
          <div className="flex items-center gap-2">
            <span className="chip chip-on"><MapPin size={14} />{location.label}</span>
            <button type="button" className="btn-ghost px-2.5!" aria-label="Remove city" onClick={() => { setLocation(null); setState("idle"); }}><X size={14} /></button>
          </div>
        ) : (
          <div className="relative">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a city" className="field" />
            {places.length > 0 && query.trim().length >= 2 && (
              <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
                {places.map((p) => (
                  <li key={`${p.lat},${p.lon}`}>
                    <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-bg"
                      onClick={() => { setLocation(p); setQuery(""); setPlaces([]); setState("idle"); }}>
                      {p.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <span className="text-xs text-muted">Only the city&apos;s coordinates are used, to get today&apos;s weather from Open-Meteo.</span>
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn" disabled={state === "saving"}>{state === "saving" ? "Saving" : "Save"}</button>
        {state === "saved" && <span className="text-sm text-accent">Saved</span>}
        {state === "error" && <span className="text-sm text-danger">Saving failed. Try again.</span>}
      </div>
    </form>
  );
}
