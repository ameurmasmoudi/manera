import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * The lock in front of the deployed backend.
 *
 * On Vercel (`VERCEL` is set on every deployment): only `/api/*` is served, and only to requests
 * carrying the app key in the `x-api-key` header. The web pages answer 404 there; they stay usable
 * on your laptop (`npm run dev`) until the mobile app replaces them.
 *
 * Locally nothing is locked, so the web pages keep calling the API without a key.
 */
export function proxy(request: NextRequest) {
  if (!process.env.VERCEL) return NextResponse.next();

  if (!request.nextUrl.pathname.startsWith("/api/")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const expected = process.env.MANERA_API_KEY;
  // Fail closed: a deployment without a key configured serves nothing.
  if (!expected) return Response.json({ error: "Server not configured." }, { status: 503 });

  if (!sameKey(request.headers.get("x-api-key") ?? "", expected)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  return NextResponse.next();
}

/** Constant-time comparison; hashing first makes both sides the same length. */
function sameKey(given: string, expected: string) {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(expected));
}

export const config = {
  // Everything except Next's own build assets.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
