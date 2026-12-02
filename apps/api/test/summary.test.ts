import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("GET /summary", () => {
  let e: SeededEnv;
  let cookie: string;
  const summary = async (month = "2026-11") => (await jsonRequest(e.app, "GET", `/api/summary?month=${month}`, cookie)).json();

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("returns November's income, spending and net in EUR", async () => {
    expect(await summary()).toMatchObject({ income: 250000, spent: 120030, net: 129970, currency: "EUR" });
  });

  it("breaks spending down by category, largest first, summing to spent", async () => {
    const s = await summary();
    expect(s.byCategory.map((c: { name: string; amount: number }) => [c.name, c.amount])).toEqual([
      ["Housing", 65000],
      ["Groceries", 24000],
      ["Shopping", 12302],
      ["Eating out", 7600],
      ["Transport", 7430],
      ["Subscriptions", 2498],
      ["Uncategorised", 1200],
    ]);
    expect(s.byCategory.reduce((sum: number, c: { amount: number }) => sum + c.amount, 0)).toBe(s.spent);
    expect(s.byCategory[1].categoryId).toBe(e.seeded.ana.categories["Groceries"]);
    expect(s.byCategory[6].categoryId).toBeNull();
  });

  it("has a 6-month trend from June to November with zeros for empty months", async () => {
    const s = await summary();
    expect(s.trend.map((t: { month: string }) => t.month)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(s.trend[0]).toEqual({ month: "2026-06", income: 0, spent: 0 });
    expect(s.trend[3]).toEqual({ month: "2026-09", income: 0, spent: 2498 });
    expect(s.trend[5]).toEqual({ month: "2026-11", income: 250000, spent: 120030 });
  });

  it("leaves the EUR→USD exchange legs out of every total (US-016)", async () => {
    const legs = e.seeded.ana.transactions.filter((t) => t.description.startsWith("Exchanged"));
    expect(legs).toHaveLength(2);
    const s = await summary();
    // Including either leg would change income (+230 USD ≈ €200) or spent (+€200).
    expect(s.income).toBe(250000);
    expect(s.spent).toBe(120030);
    expect(s.byCategory.some((c: { amount: number }) => c.amount === 20000)).toBe(false);
  });

  it("answers an empty month with zeros and no categories", async () => {
    expect(await summary("2026-04")).toMatchObject({ income: 0, spent: 0, net: 0, byCategory: [] });
  });

  it("rejects a malformed month", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/summary?month=2026-13", cookie);
    expect(res.status).toBe(422);
  });

  it("recomputes in USD after PATCH /me, without changing stored amounts (US-014)", async () => {
    const before = await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id));
    await jsonRequest(e.app, "PATCH", "/api/me", cookie, { baseCurrency: "USD" });
    const usd = await summary();
    expect(usd.currency).toBe("USD");
    expect(usd.income).toBe(287500); // €2,500.00 × 1.15
    expect(usd.spent).toBeGreaterThan(120030);
    const after = await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id));
    expect(after.map((t) => t.amountMinor)).toEqual(before.map((t) => t.amountMinor));

    await jsonRequest(e.app, "PATCH", "/api/me", cookie, { baseCurrency: "EUR" });
    expect(await summary()).toMatchObject({ income: 250000, spent: 120030, net: 129970, currency: "EUR" });
  });
});
