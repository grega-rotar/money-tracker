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
import { bankRevoker } from "./services/bank-revoke";
import { recoverAiJobs } from "./services/ai-usage";
import { ClaudePoolProvider } from "./ai/claude-pool";
import { MockAiProvider } from "./ai/mock";
import type { AiDeps } from "./routes/ai";
import { execFile } from "node:child_process";

const aiConfig = env.ai; // throws on invalid AI_* values, like the other required vars
const db = createDb(env.databaseUrl);
await runMigrations(db);
// Jobs that were running when the process stopped will never finish.
await recoverAiJobs(db);

/** True when `CLAUDE_POOL_BIN --pool-version` runs within 5 s. */
function poolRunnable(bin: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(bin, ["--pool-version"], { timeout: 5_000, env: { PATH: process.env.PATH ?? "" } }, (err) => resolve(!err));
  });
}

let ai: AiDeps | undefined;
if (aiConfig?.provider === "mock") {
  // Development only, like BANK_PROVIDER=mock.
  ai = { provider: new MockAiProvider({ delayMs: 1_500 }), config: aiConfig };
} else if (aiConfig?.provider === "claude-pool") {
  if (await poolRunnable(aiConfig.bin)) ai = { provider: new ClaudePoolProvider(aiConfig), config: aiConfig };
  else console.error("AI disabled: claude-pool not runnable");
}
let bank: BankProvider;
if (env.bankProvider === "mock") {
  // Local development: the PRD's mock provider; its "bank" approves at once.
  const { MockEnableBanking } = await import("../test/mocks/enable-banking");
  bank = new MockEnableBanking({ authBaseUrl: `${env.betterAuthUrl}/api/bank/callback` });
} else {
  bank = new EnableBankingProvider(env.enableBanking);
}

const auth = createAuth({
  beforeDeleteUser: bankRevoker(db, bank, env.bankTokenKey),
  db,
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,
  extraTrustedOrigins: env.extraTrustedOrigins,
  mailer: createSmtpMailer(env.smtp),
});

const app = createApp({ db, auth, bank, bankTokenKey: env.bankTokenKey, publicUrl: env.betterAuthUrl, ai });
if (process.env.DISABLE_JOBS !== "1") {
  registerJobs(
    { schedule: (expr, run, opts) => void cron.schedule(expr, () => void run().catch(console.error), opts) },
    { db, bank, bankTokenKey: env.bankTokenKey },
  );
}
if (env.bankProvider === "mock") {
  // Development only: lets a manual test make the mock bank return its 3 later rows.
  const mock = bank as import("../test/mocks/enable-banking").MockEnableBanking;
  app.post("/dev/mock-bank/advance", (c) => {
    mock.advance();
    return c.json({ ok: true });
  });
}

serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
