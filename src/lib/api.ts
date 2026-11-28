import "server-only";
import { APICallError } from "ai";
import { MissingKeyError } from "@/lib/ai/models";

/** Turns known failures into clear JSON errors for the UI. */
export function errorResponse(error: unknown, fallback = "Something went wrong. Check the server logs."): Response {
  if (error instanceof MissingKeyError) {
    return Response.json({ error: error.message }, { status: 500 });
  }
  // Free tier: Gemini answers 429 when you hit the per-minute or per-day limit.
  if (APICallError.isInstance(error) && error.statusCode === 429) {
    return Response.json({ error: "Gemini rate limit reached (free tier). Wait a minute and try again." }, { status: 429 });
  }
  console.error(error);
  return Response.json({ error: fallback }, { status: 500 });
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Vercel's request limit is 4.5 MB.

export function checkImage(file: FormDataEntryValue | null): File | Response {
  if (!(file instanceof File)) return Response.json({ error: "Missing image." }, { status: 400 });
  if (!IMAGE_TYPES.includes(file.type)) return Response.json({ error: `Unsupported image type: ${file.type}` }, { status: 400 });
  if (file.size > MAX_IMAGE_BYTES) return Response.json({ error: "Image too large. It should be shrunk in the browser first." }, { status: 413 });
  return file;
}

/** Strip embeddings before sending items/references to the browser: they're big and useless there. */
export function withoutEmbedding<T extends { embedding: unknown }>(row: T): Omit<T, "embedding"> {
  const { embedding: _embedding, ...rest } = row;
  void _embedding;
  return rest;
}
