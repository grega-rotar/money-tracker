import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

export function createDb(url: string) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 3_000,
  });
  // An idle client losing its connection (database restarted) must not crash the process.
  pool.on("error", () => undefined);
  return drizzle(pool, { schema });
}

export type Db = ReturnType<typeof createDb>;
