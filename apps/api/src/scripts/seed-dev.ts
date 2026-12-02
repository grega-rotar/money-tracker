import { createDb } from "../db/client";
import { runMigrations } from "../db/migrate";
import { resetDatabase, seedDatabase } from "../db/seed";
import { env } from "../env";

const reset = process.argv.includes("--reset");
const db = createDb(env.databaseUrl);
await runMigrations(db);
if (reset) await resetDatabase(db);
const seeded = await seedDatabase(db);
console.log(
  `Seeded ${Object.values(seeded)
    .map((u) => `${u.email} (${u.transactions.length} transactions)`)
    .join(", ")}`,
);
await db.$client.end();
