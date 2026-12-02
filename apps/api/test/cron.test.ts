import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client";
import { bankConnections, transactions } from "../src/db/schema";
import { registerJobs, type Scheduler } from "../src/jobs";
import { SYNC_SCHEDULE, runSyncJob } from "../src/services/bank-sync";
import { AI_CLEANUP_SCHEDULE } from "../src/services/ai-usage";
import { TEST_BANK_TOKEN_KEY } from "./helpers/app";
import { connectRevolut } from "./helpers/bank";
import { startSeeded, type SeededEnv } from "./helpers/seeded";
import { MockEnableBanking } from "./mocks/enable-banking";

describe("scheduled bank sync", () => {
  let e: SeededEnv;
  let mock: MockEnableBanking;
  let conn: Awaited<ReturnType<typeof connectRevolut>>;

  beforeAll(async () => {
    mock = new MockEnableBanking({ fetchDelayMs: 300 });
    e = await startSeeded({ bank: mock });
    conn = await connectRevolut(e, await e.as("ana"));
  });
  afterAll(async () => {
    await e.close();
  });

  it("runs every 6 hours (at most 4 unattended calls per account per day)", () => {
    const scheduled: { expr: string; tz?: string }[] = [];
    const scheduler: Scheduler = { schedule: (expr, _run, opts) => void scheduled.push({ expr, tz: opts?.timezone }) };
    registerJobs(scheduler, { db: e.t.db, bank: mock, bankTokenKey: TEST_BANK_TOKEN_KEY });
    expect(SYNC_SCHEDULE).toBe("0 */6 * * *");
    expect(scheduled).toContainEqual({ expr: "0 */6 * * *", tz: "UTC" });
  });

  it("syncs every active connection once when two API processes run it at the same moment", async () => {
    // Two processes = two separate connection pools to the same database.
    const other = createDb(e.t.url);
    const deps = (db: typeof e.t.db) => ({ db, bank: mock, bankTokenKey: TEST_BANK_TOKEN_KEY });
    const before = mock.callsTo("fetchTransactions").length;
    const [a, b] = await Promise.all([runSyncJob(deps(e.t.db)), runSyncJob(deps(other))]);
    await other.$client.end();

    expect([a.ran, b.ran].sort()).toEqual([false, true]);
    const calls = mock.callsTo("fetchTransactions").slice(before);
    const perAccount = calls.reduce<Record<string, number>>((m, c) => ({ ...m, [c.args[1] as string]: (m[c.args[1] as string] ?? 0) + 1 }), {});
    expect(perAccount).toEqual({ "rev-eur": 1, "rev-usd": 1 });
    const rows = await e.t.db.select().from(transactions).where(eq(transactions.accountId, conn.eurAccount.id));
    expect(rows).toHaveLength(10);
  });

  it("registers the AI cleanup job at 03:30 UTC (whether or not AI is enabled)", () => {
    const scheduled: { expr: string; tz?: string }[] = [];
    registerJobs({ schedule: (expr, _run, opts) => void scheduled.push({ expr, tz: opts?.timezone }) }, { db: e.t.db });
    expect(AI_CLEANUP_SCHEDULE).toBe("30 3 * * *");
    expect(scheduled).toContainEqual({ expr: "30 3 * * *", tz: "UTC" });
  });

  it("skips connections that are not active", async () => {
    await e.t.db.update(bankConnections).set({ status: "expired" }).where(eq(bankConnections.id, conn.connection.id));
    const before = mock.callsTo("fetchTransactions").length;
    await runSyncJob({ db: e.t.db, bank: mock, bankTokenKey: TEST_BANK_TOKEN_KEY });
    expect(mock.callsTo("fetchTransactions").length).toBe(before);
  });
});
