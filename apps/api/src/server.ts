import { serve } from "@hono/node-server";
import cron from "node-cron";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { createDb } from "./db/client";
import { runMigrations } from "./db/migrate";
import { env } from "./env";
import { registerJobs } from "./jobs";
import { createSmtpMailer } from "./mail";
import { EnableBankingProvider } from "./bank/enable-banking";
import type { BankProvider } from "./bank/provider";

const db = createDb(env.databaseUrl);
await runMigrations(db);

const auth = createAuth({
  db,
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,
  extraTrustedOrigins: env.extraTrustedOrigins,
  mailer: createSmtpMailer(env.smtp),
});

let bank: BankProvider;
if (env.bankProvider === "mock") {
  // Local development: the PRD's mock provider; its "bank" approves at once.
  const { MockEnableBanking } = await import("../test/mocks/enable-banking");
  bank = new MockEnableBanking({ authBaseUrl: `${env.betterAuthUrl}/api/bank/callback` });
} else {
  bank = new EnableBankingProvider(env.enableBanking);
}

const app = createApp({ db, auth, bank, bankTokenKey: env.bankTokenKey, publicUrl: env.betterAuthUrl });
if (process.env.DISABLE_JOBS !== "1") {
  registerJobs({ schedule: (expr, run, opts) => void cron.schedule(expr, () => void run().catch(console.error), opts) }, { db });
}
serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
