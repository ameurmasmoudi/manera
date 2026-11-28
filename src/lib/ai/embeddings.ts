import "server-only";
import { embed } from "ai";
import type { GoogleEmbeddingModelOptions } from "@ai-sdk/google";
import { EMBEDDING_DIMENSIONS, embeddingModel } from "./models";
import { normalize } from "@/lib/vector";

/**
 * Turns text into a vector that captures its meaning.
 * Items and references are embedded the same way, so they live in one shared
 * space: "references with something like my green overshirt" works.
 */
export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: embeddingModel(),
    value: text,
    providerOptions: {
      google: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: "SEMANTIC_SIMILARITY",
      } satisfies GoogleEmbeddingModelOptions,
    },
  });
  // Truncated embeddings must be re-normalized before cosine similarity.
  return normalize(embedding);
}
