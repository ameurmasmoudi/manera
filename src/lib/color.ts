/**
 * Color math for the playbook checks (docs/playbook.md, section 2).
 * Items store each color as a fixed name + hex, so code can reason about hue relationships.
 */

export type Hsl = { h: number; s: number; l: number };

/** "#2f3e55" → { h: 0-360, s: 0-1, l: 0-1 }. Returns null for anything that isn't a 3 or 6 digit hex. */
export function hexToHsl(hex: string): Hsl | null {
  let m = hex.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(m)) m = m.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/.test(m)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

/** Distance between two hues on the color wheel, 0-180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Largest distance between any two hues in the list (0 for fewer than two). */
export function hueSpread(hues: number[]): number {
  let max = 0;
  for (let i = 0; i < hues.length; i++)
    for (let j = i + 1; j < hues.length; j++) max = Math.max(max, hueDistance(hues[i], hues[j]));
  return max;
}

/** Average of hues on the circle (350° and 10° average to 0°, not 180°). */
export function meanHue(hues: number[]): number {
  const x = hues.reduce((sum, h) => sum + Math.cos((h * Math.PI) / 180), 0);
  const y = hues.reduce((sum, h) => sum + Math.sin((h * Math.PI) / 180), 0);
  const h = (Math.atan2(y, x) * 180) / Math.PI;
  return h < 0 ? h + 360 : h;
}

/**
 * Groups hues that read as "the same color" (within `gap` degrees of a neighbor).
 * Rust + orange → one group; rust + teal → two groups.
 */
export function groupHues<T extends { h: number }>(colors: T[], gap = 30): T[][] {
  if (colors.length === 0) return [];
  const sorted = [...colors].sort((a, b) => a.h - b.h);
  const groups: T[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].h - sorted[i - 1].h <= gap) groups[groups.length - 1].push(sorted[i]);
    else groups.push([sorted[i]]);
  }
  // The wheel wraps around: 350° and 5° belong together.
  if (groups.length > 1) {
    const first = groups[0];
    const last = groups[groups.length - 1];
    if (first[0].h + 360 - last[last.length - 1].h <= gap) {
      groups[0] = [...last, ...first];
      groups.pop();
    }
  }
  return groups;
}
