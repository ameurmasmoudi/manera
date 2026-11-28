import type { SEASONS } from "@/lib/tag-schema";

type Season = (typeof SEASONS)[number];

const NORTH: Season[] = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"];
const FLIP: Record<Season, Season> = { winter: "summer", summer: "winter", spring: "fall", fall: "spring" };

/** Meteorological season. Southern hemisphere (negative latitude) is flipped. */
export function seasonFor(date: Date, lat: number | null = null): Season {
  const north = NORTH.at(date.getMonth())!;
  return lat !== null && lat < 0 ? FLIP[north] : north;
}
