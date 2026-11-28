import "server-only";

/**
 * Today's weather from Open-Meteo (free, no API key).
 * The SERVER fetches this before calling the model: it's needed on almost every
 * outfit request, so it goes in the context instead of costing the agent a tool call.
 */

export type Weather = {
  summary: string;
  nowC: number;
  minC: number;
  maxC: number;
  rainChance: number;
};

const CODES: [number[], string][] = [
  [[0], "clear"],
  [[1, 2], "partly cloudy"],
  [[3], "overcast"],
  [[45, 48], "foggy"],
  [[51, 53, 55, 56, 57], "drizzle"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "rain"],
  [[71, 73, 75, 77, 85, 86], "snow"],
  [[95, 96, 99], "thunderstorms"],
];

export function describeCode(code: number): string {
  return CODES.find(([codes]) => codes.includes(code))?.[1] ?? "mixed";
}

export async function getWeather(lat: number, lon: number): Promise<Weather | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "1",
  }).toString();

  try {
    // Never let weather slow the stylist down: give up after 3 seconds.
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      summary: describeCode(data.current.weather_code),
      nowC: Math.round(data.current.temperature_2m),
      minC: Math.round(data.daily.temperature_2m_min[0]),
      maxC: Math.round(data.daily.temperature_2m_max[0]),
      rainChance: data.daily.precipitation_probability_max[0] ?? 0,
    };
  } catch {
    return null;
  }
}

export function weatherLine(w: Weather | null): string {
  if (!w) return "unknown (no location set or weather service unavailable)";
  return `${w.summary}, ${w.nowC}°C now (${w.minC} to ${w.maxC}°C today), ${w.rainChance}% chance of rain`;
}
