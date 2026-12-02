import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations } from "../src/db/migrate";
import { startTestDb, type TestDb } from "./helpers/db";

const EXPECTED_TABLES = [
  "users",
  "sessions",
  "auth_accounts",
  "verifications",
  "rate_limits",
  "accounts",
  "transactions",
  "categories",
  "merchant_rules",
  "budgets",
  "fx_rates",
  "bank_connections",
  "imports",
  "recurring_series",
  "import_drafts",
  "ai_insights",
  "ai_runs",
];

describe("migrations", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await startTestDb({ migrate: false });
  });
  afterAll(async () => {
    await t.close();
  });

  it("create exactly the 17 expected tables on an empty database", async () => {
    const before = await t.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    expect(before.rows).toHaveLength(0);

    await runMigrations(t.db);

    const after = await t.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables
          where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    expect(after.rows.map((r) => r.table_name).sort()).toEqual([...EXPECTED_TABLES].sort());
  });
});
