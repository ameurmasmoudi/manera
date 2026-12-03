import type { SEASONS } from "@/lib/tag-schema";

type Season = (typeof SEASONS)[number];

const NORTH: Season[] = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"];
const FLIP: Record<Season, Season> = { winter: "summer", summer: "winter", spring: "fall", fall: "spring" };

/** Meteorological season. Southern hemisphere (negative latitude) is flipped. */
export function seasonFor(date: Date, lat: number | null = null): Season {
  const north = NORTH.at(date.getMonth())!;
  return lat !== null && lat < 0 ? FLIP[north] : north;
}

/**
 * Seasons the day's weather feels like, from the coolest to the warmest part of the day (°C, as the user
 * feels it). A mild winter (Tunis in December, 11-17°C) is spring/fall weather: the wardrobe pool must
 * include spring/fall pieces, or the stylist only sees heavy winter clothes.
 */
export function weatherSeasons(lowC: number, highC: number): Season[] {
  const seasons: Season[] = [];
  if (lowC < 12) seasons.push("winter");
  if (lowC < 22 && highC >= 8) seasons.push("spring", "fall");
  if (highC >= 22) seasons.push("summer");
  return seasons;
}
