/**
 * Neon URLs come with sslmode=require, which pg already treats as verify-full (and warns about).
 * Say verify-full explicitly: same behavior, no warning, and it stays strict when pg v9 changes the meaning.
 */
export function strictSsl(url: string): string {
  const u = new URL(url);
  u.searchParams.set("sslmode", "verify-full");
  return u.toString();
}
