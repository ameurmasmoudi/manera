/**
 * City search for the weather location, via Open-Meteo's free geocoding API (no key).
 * Only the city name the user typed is sent.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q || q.length < 2) return Response.json({ results: [] });

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: q, count: "5", language: "en", format: "json" }).toString();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return Response.json({ results: [] });
    const data = await res.json();
    const results = (data.results ?? []).map(
      (r: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({
        label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
        lat: r.latitude,
        lon: r.longitude,
      }),
    );
    return Response.json({ results });
  } catch {
    return Response.json({ results: [] });
  }
}
