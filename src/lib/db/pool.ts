import "server-only";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { strictSsl } from "./url";

let pool: Pool | null = null;

/**
 * One pool per server instance, over Neon's POOLED url (PgBouncer).
 * attachDatabasePool lets Vercel Fluid compute close idle clients before an instance is suspended
 * (it does nothing locally).
 */
export function getPool(): Pool {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Run `neon env pull`.");
  pool = new Pool({ connectionString: strictSsl(url), max: 5, idleTimeoutMillis: 10_000 });
  attachDatabasePool(pool);
  return pool;
}
