import { STREAK_DAYS } from "@money/core/fixtures/streak.ts";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema";
import { transactionsRepo } from "../src/repos/transactions";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

const NOV_20 = "2026-11-20T12:00:00Z";

describe("GET /api/streak", () => {
  let e: SeededEnv;
  let clock = new Date(NOV_20);
  let ana: string;
  let anaId: string;

  const streak = async (query = "", cookie: string | null = ana) => {
    const res = await jsonRequest(e.app, "GET", `/api/streak${query}`, cookie);
    return { status: res.status, body: await res.json() };
  };

  const setCreated = (userId: string, iso: string, ...where: Parameters<typeof and>) =>
    e.t.db
      .update(transactions)
      .set({ createdAt: new Date(iso) })
      .where(and(eq(transactions.userId, userId), ...where));

  /** The PRD scenario: everything 1 Nov, then Uber 18, Mercator (19 Nov) 19, Market stall 20, Trgovina 16 Nov 23:30Z. */
  async function anaScenario() {
    await e.t.db.update(transactions).set({ source: "manual" }).where(eq(transactions.userId, anaId));
    await setCreated(anaId, "2026-11-01T09:00:00Z");
    await setCreated(anaId, "2026-11-18T08:00:00Z", eq(transactions.description, "Uber"));
    await setCreated(anaId, "2026-11-19T08:00:00Z", eq(transactions.description, "Mercator"), eq(transactions.date, "2026-11-19"));
    await setCreated(anaId, "2026-11-20T08:00:00Z", eq(transactions.description, "Market stall"));
    const long = e.seeded.ana.transactions.find((t) => t.description.startsWith("Trgovina z zelo dolgim"))!;
    await setCreated(anaId, "2026-11-16T23:30:00Z", eq(transactions.id, long.id));
  }

  beforeAll(async () => {
    e = await startSeeded({ now: () => clock });
    ana = await e.as("ana");
    anaId = e.seeded.ana.id;
  });
  afterAll(async () => {
    await e.close();
  });
  beforeEach(async () => {
    clock = new Date(NOV_20);
    await anaScenario();
  });

  it("has Ana's 24 seeded transactions to work with", async () => {
    const rows = await e.t.db.select().from(transactions).where(eq(transactions.userId, anaId));
    expect(rows).toHaveLength(24);
  });

  it("answers 401 without a session", async () => {
    expect(await streak("", null)).toEqual({ status: 401, body: { error: "Unauthorized" } });
  });

  it("answers 422 for an unknown time zone", async () => {
    expect(await streak("?tz=Mars/Base")).toEqual({ status: 422, body: { error: "Unknown time zone" } });
  });

  it("counts local days in Europe/Ljubljana (16 Nov 23:30Z is 17 Nov there)", async () => {
    expect(await streak("?tz=Europe/Ljubljana")).toEqual({
      status: 200,
      body: { current: 4, todayLogged: true, today: "2026-11-20", days: STREAK_DAYS },
    });
  });

  it("counts UTC days with tz=UTC, and defaults to UTC", async () => {
    const utc = await streak("?tz=UTC");
    expect(utc.status).toBe(200);
    expect(utc.body.current).toBe(3);
    const day = (d: string) => utc.body.days.find((x: { date: string }) => x.date === d).logged;
    expect(day("2026-11-16")).toBe(true);
    expect(day("2026-11-17")).toBe(false);
    expect(await streak("")).toEqual(utc);
  });

  it("keeps yesterday's streak when today is not logged yet, and drops it after a missed day", async () => {
    clock = new Date("2026-11-21T12:00:00Z");
    const next = (await streak("?tz=Europe/Ljubljana")).body;
    expect(next.current).toBe(4);
    expect(next.todayLogged).toBe(false);
    clock = new Date("2026-11-22T12:00:00Z");
    expect((await streak("?tz=Europe/Ljubljana")).body.current).toBe(0);
  });

  it("ignores bank-synced rows and counts manual, csv and smart", async () => {
    await e.t.db
      .update(transactions)
      .set({ source: "bank" })
      .where(and(eq(transactions.userId, anaId), eq(transactions.description, "Market stall")));
    const bank = (await streak("?tz=Europe/Ljubljana")).body;
    expect(bank.current).toBe(3);
    expect(bank.todayLogged).toBe(false);

    for (const source of ["csv", "smart"]) {
      await e.t.db
        .update(transactions)
        .set({ source })
        .where(and(eq(transactions.userId, anaId), inArray(transactions.description, ["Market stall", "Uber"])));
      const s = (await streak("?tz=Europe/Ljubljana")).body;
      expect(s.current).toBe(4);
      expect(s.todayLogged).toBe(true);
    }
  });

  it("ignores rows created after the app clock", async () => {
    await setCreated(anaId, "2026-11-25T08:00:00Z", eq(transactions.description, "Netflix"));
    expect((await streak("?tz=Europe/Ljubljana")).body.current).toBe(4);
  });

  it("reads at most the last 400 days of created_at", async () => {
    const repo = transactionsRepo(e.t.db);
    await setCreated(anaId, "2025-10-17T13:00:00Z", eq(transactions.description, "Netflix")); // 399 days back
    await setCreated(anaId, "2025-10-15T11:00:00Z", eq(transactions.description, "Spotify")); // 401 days back
    const dates = await repo.loggedDates(anaId, "UTC", clock);
    expect(dates).toContain("2025-10-17");
    expect(dates).not.toContain("2025-10-15");
  });

  it("only counts the signed-in user's rows", async () => {
    const borId = e.seeded.bor.id;
    await setCreated(borId, "2026-11-20T08:00:00Z");
    expect((await streak("?tz=Europe/Ljubljana")).body.current).toBe(4);
    const bor = (await streak("?tz=Europe/Ljubljana", await e.as("bor"))).body;
    expect(bor.current).toBe(1);
    expect(bor.days.filter((d: { logged: boolean }) => d.logged).map((d: { date: string }) => d.date)).toEqual(["2026-11-20"]);
    const borRows = await e.t.db.select().from(transactions).where(eq(transactions.userId, borId));
    expect(borRows).toHaveLength(5);
  });
});
