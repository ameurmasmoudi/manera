import "server-only";
import { google } from "@ai-sdk/google";

/**
 * All model choices in one place. Pick models your Gemini free tier allows
 * (aistudio.google.com) and override them in .env.local if needed.
 */
export const visionModel = () => google(process.env.GEMINI_MODEL ?? "gemini-3.8-flash");
export const agentModel = () => google(process.env.GEMINI_AGENT_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-3.8-flash");
export const embeddingModel = () => google.embedding(process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001");

/** 768 dims: plenty for similarity, small to store, and a common pgvector size. */
export const EMBEDDING_DIMENSIONS = 768;

export function assertApiKey() {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new MissingKeyError();
  }
}

export class MissingKeyError extends Error {
  constructor() {
    super("Missing GOOGLE_GENERATIVE_AI_API_KEY. Add it to .env.local and restart the dev server.");
  }
}
