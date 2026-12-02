import type { Db } from "./db/client";
import type { BankProvider } from "./bank/provider";
import { runSyncJob, SYNC_SCHEDULE } from "./services/bank-sync";
import { FX_SCHEDULE, runFxJob } from "./services/fx";
import { AI_CLEANUP_SCHEDULE, runAiCleanup } from "./services/ai-usage";

/** The part of node-cron the API uses, so tests can capture what gets scheduled. */
export interface Scheduler {
  schedule(expression: string, run: () => Promise<void>, options?: { timezone?: string }): void;
}

export interface JobDeps {
  db: Db;
  fetch?: typeof fetch;
  bank?: BankProvider;
  bankTokenKey?: string;
}

/** Registers the scheduled jobs that run inside the API process (UTC). */
export function registerJobs(scheduler: Scheduler, deps: JobDeps): void {
  scheduler.schedule(FX_SCHEDULE, () => runFxJob(deps.db, deps.fetch ?? fetch), { timezone: "UTC" });
  // Registered whether or not AI is enabled: drafts and run logs may exist from before.
  scheduler.schedule(AI_CLEANUP_SCHEDULE, () => runAiCleanup(deps.db), { timezone: "UTC" });
  const { bank, bankTokenKey } = deps;
  if (bank && bankTokenKey) {
    scheduler.schedule(SYNC_SCHEDULE, async () => void (await runSyncJob({ db: deps.db, bank, bankTokenKey })), { timezone: "UTC" });
  }
}
