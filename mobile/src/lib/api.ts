import { File } from "expo-file-system";

/**
 * The backend: the deployed Next.js API on Vercel, locked by the app key (src/proxy.ts).
 * Both values are baked into the build from mobile/.env (EXPO_PUBLIC_* are inlined by Metro).
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
const API_KEY = process.env.EXPO_PUBLIC_API_KEY ?? "";

export const authHeaders: Record<string, string> = { "x-api-key": API_KEY };

export const apiUrl = (path: string) => `${API_URL}${path}`;

/** Thrown with the server's own message ({ error: "..." }) when there is one. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  if (!API_URL) throw new ApiError("The app has no server address yet (EXPO_PUBLIC_API_URL).", 0);
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      ...rest,
      headers: { ...authHeaders, ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(headers as object) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error ?? `Request failed (${res.status}).`, res.status);
  return body as T;
}

/** Image paths in API answers are relative (/api/images/<id>) and need the key. */
export function imageSource(path: string) {
  return { uri: path.startsWith("http") ? path : apiUrl(path), headers: authHeaders, cacheKey: path };
}

export const imagePath = (imageId: string) => `/api/images/${imageId}`;

/**
 * A local file (photo, cut-out) as a multipart part. Expo's fetch (the global one) reads a part's
 * `name`, `type` and `bytes()`; it doesn't take React Native's `{ uri }` parts
 * (node_modules/expo/src/winter/fetch/convertFormData.ts).
 */
export function filePart(uri: string, type: string, name: string) {
  return { name, type, bytes: () => new File(uri).bytes() } as unknown as Blob;
}

/** The phone's own date: "today" for the user, whatever time zone the server runs in. */
export function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
