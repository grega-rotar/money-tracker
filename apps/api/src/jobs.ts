import type { Db } from "./db/client";
import { FX_SCHEDULE, runFxJob } from "./services/fx";

/** The part of node-cron the API uses, so tests can capture what gets scheduled. */
export interface Scheduler {
  schedule(expression: string, run: () => Promise<void>, options?: { timezone?: string }): void;
}

export interface JobDeps {
  db: Db;
  fetch?: typeof fetch;
}

/** Registers the scheduled jobs that run inside the API process (UTC). */
export function registerJobs(scheduler: Scheduler, deps: JobDeps): void {
  scheduler.schedule(FX_SCHEDULE, () => runFxJob(deps.db, deps.fetch ?? fetch), { timezone: "UTC" });
}
