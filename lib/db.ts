import "server-only";
import { connection } from "next/server";
import { Pool } from "pg";

// One pool per server process. In dev, hot reload re-runs this module,
// so keep the pool on globalThis to avoid opening new connections each time.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local.");
  }
  return new Pool({ connectionString, max: 5 });
}

export function getPool(): Pool {
  if (!globalForDb.pgPool) globalForDb.pgPool = createPool();
  return globalForDb.pgPool;
}

export async function query<T extends object>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  // Data is always live: tell Next not to prerender anything that queries the DB.
  await connection();
  const result = await getPool().query<T>(text, params);
  return result.rows;
}
