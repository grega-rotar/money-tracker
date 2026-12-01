import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { createDb, type Db } from "../../src/db/client";
import { runMigrations } from "../../src/db/migrate";

export interface TestDb {
  container: StartedPostgreSqlContainer;
  url: string;
  db: Db;
  close: () => Promise<void>;
}

/** Starts a fresh PostgreSQL 17 for one test file and applies all migrations. */
export async function startTestDb(opts: { migrate?: boolean } = {}): Promise<TestDb> {
  const container = await new PostgreSqlContainer("postgres:17-alpine").start();
  const url = container.getConnectionUri();
  const db = createDb(url);
  if (opts.migrate !== false) await runMigrations(db);
  return {
    container,
    url,
    db,
    close: async () => {
      await db.$client.end().catch(() => undefined);
      await container.stop().catch(() => undefined);
    },
  };
}
