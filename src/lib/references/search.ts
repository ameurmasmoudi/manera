import { cosine } from "@/lib/vector";
import type { Reference } from "@/lib/store/types";

/**
 * Hybrid search = exact filters + meaning (embeddings).
 *   Filters handle what can be checked exactly: season, formality, vibe.
 *   Embeddings handle fuzzy things: "cozy rainy day", "something like my green overshirt".
 *
 * Pure function (no database, no network) so it's easy to test.
 * In step 1 the same logic becomes one SQL query with pgvector.
 */

export type ReferenceFilters = {
  season?: Reference["seasons"][number];
  formality?: { min: number; max: number };
  vibe?: string[];
};

export type ReferenceHit = {
  id: string;
  annotation: string;
  key_pieces: string[];
  vibe: string[];
  formality: number;
  seasons: string[];
  match_score: number | null;
};

export type SearchResult = { results: ReferenceHit[]; hint?: string };

/** Below this, a "match" is mostly noise. */
export const MIN_SCORE = 0.35;
/** Above this, two references are near-identical (same post saved twice). */
export const DUPLICATE_SCORE = 0.95;

export function searchReferences(
  refs: Reference[],
  opts: ReferenceFilters & { queryVector?: number[] | null; limit?: number },
): SearchResult {
  const limit = Math.min(Math.max(opts.limit ?? 8, 1), 15);
  const vibe = opts.vibe?.map((v) => v.toLowerCase());

  const filtered = refs.filter(
    (r) =>
      (!opts.season || r.seasons.includes(opts.season)) &&
      (!opts.formality || (r.formality >= opts.formality.min && r.formality <= opts.formality.max)) &&
      (!vibe?.length || r.vibe.some((v) => vibe.includes(v.toLowerCase()))),
  );

  let ranked: { ref: Reference; score: number | null }[];
  if (opts.queryVector) {
    const q = opts.queryVector;
    ranked = filtered
      .filter((r) => r.embedding)
      .map((ref) => ({ ref, score: cosine(q, ref.embedding!) }))
      .filter((r) => r.score! >= MIN_SCORE)
      .sort((a, b) => b.score! - a.score!);
  } else {
    // No query: newest first (refs are stored newest first).
    ranked = filtered.map((ref) => ({ ref, score: null }));
  }

  const results = ranked.slice(0, limit).map(({ ref, score }) => ({
    id: ref.id,
    annotation: ref.annotation,
    key_pieces: ref.keyPieces,
    vibe: ref.vibe,
    formality: ref.formality,
    seasons: ref.seasons,
    match_score: score === null ? null : Math.round(score * 100) / 100,
  }));

  if (results.length > 0) return { results };
  return { results, hint: emptyHint(refs.length, filtered.length, opts) };
}

/** Errors that tell the agent what to do next: agents recover much better this way. */
function emptyHint(total: number, afterFilters: number, opts: ReferenceFilters & { queryVector?: number[] | null }): string {
  if (total === 0) return "The user has no saved references yet. Work from their taste profile and wardrobe instead.";
  if (afterFilters === 0) {
    const active = [opts.season && "season", opts.formality && "formality", opts.vibe?.length && "vibe"].filter(Boolean);
    return `No references match the ${active.join(" + ")} filter. Try removing ${active.length > 1 ? "one of them" : "it"}.`;
  }
  return "References exist for these filters, but none are close to the query. Try a broader query or drop the query.";
}

/** Returns the most similar existing reference if it's a near-duplicate. */
export function findDuplicate(refs: Reference[], vector: number[]): Reference | null {
  let best: { ref: Reference; score: number } | null = null;
  for (const ref of refs) {
    if (!ref.embedding) continue;
    const score = cosine(vector, ref.embedding);
    if (!best || score > best.score) best = { ref, score };
  }
  return best && best.score >= DUPLICATE_SCORE ? best.ref : null;
}
