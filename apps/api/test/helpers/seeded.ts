import { SEED_PASSWORD } from "@money/core/fixtures/dev-seed.ts";
import { seedDatabase, type Seeded } from "../../src/db/seed";
import type { BankProvider } from "../../src/bank/provider";
import type { AiDeps } from "../../src/routes/ai";
import { createTestApp, signIn, type TestApp } from "./app";
import { startTestDb, type TestDb } from "./db";

export interface SeededEnv {
  t: TestDb;
  app: TestApp;
  seeded: Seeded;
  outbox: ReturnType<typeof createTestApp>["outbox"];
  /** Session Cookie header for a seeded user. */
  as: (key: "ana" | "bor") => Promise<string>;
  close: () => Promise<void>;
}

/** Fresh database with the PRD §12 dev seed, and an app instance on top. */
export async function startSeeded(opts: { bank?: BankProvider; ai?: AiDeps; now?: () => Date } = {}): Promise<SeededEnv> {
  const t = await startTestDb();
  const seeded = await seedDatabase(t.db);
  const { app, outbox } = createTestApp(t.db, { bank: opts.bank, ai: opts.ai, now: opts.now });
  const cookies = new Map<string, string>();
  return {
    t,
    app,
    seeded,
    outbox,
    as: async (key) => {
      if (!cookies.has(key)) cookies.set(key, await signIn(app, seeded[key].email, SEED_PASSWORD));
      return cookies.get(key)!;
    },
    close: () => t.close(),
  };
}

export function jsonRequest(
  app: TestApp,
  method: string,
  path: string,
  cookie: string | null,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  return app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}
