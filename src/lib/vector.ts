/** Small vector helpers. Pure functions, so they are easy to test. */

export function normalize(v: number[]): number[] {
  const length = Math.hypot(...v);
  return length === 0 ? v : v.map((x) => x / length);
}

/** Cosine similarity. For normalized vectors this is just the dot product. Range -1..1. */
export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error(`Vector size mismatch: ${a.length} vs ${b.length}`);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
