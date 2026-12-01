import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { budgets } from "../src/db/schema";
import { budgetStatus } from "../src/services/budgets";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("monthly budgets", () => {
  let e: SeededEnv;
  let cookie: string;
  const cat = (name: string) => e.seeded.ana.categories[name]!;
  const put = (body: unknown) => jsonRequest(e.app, "PUT", "/api/budgets", cookie, body);
  const list = async (month: string) =>
    (await (await jsonRequest(e.app, "GET", `/api/budgets?month=${month}`, cookie)).json()).items as {
      categoryId: string;
      name: string;
      budget: number;
      spent: number;
      remaining: number;
      percent: number;
      status: string;
    }[];
  const find = async (month: string, name: string) => (await list(month)).find((b) => b.name === name);

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("stores a budget in the base currency", async () => {
    const res = await put({ categoryId: cat("Groceries"), amount: 30000, fromMonth: "2026-11" });
    expect(res.status).toBe(200);
    const rows = await e.t.db
      .select()
      .from(budgets)
      .where(and(eq(budgets.userId, e.seeded.ana.id), eq(budgets.categoryId, cat("Groceries"))));
    expect(rows.map((r) => [r.amountMinor, r.fromMonth])).toEqual([[30000, "2026-11"]]);
    expect(await res.json()).toMatchObject({ categoryId: cat("Groceries"), amount: 30000, fromMonth: "2026-11", currency: "EUR" });
  });

  it("reports Groceries at 80% ok and Eating out at 127% over for November", async () => {
    expect(await find("2026-11", "Groceries")).toMatchObject({ budget: 30000, spent: 24000, remaining: 6000, percent: 80, status: "ok" });
    expect(await find("2026-11", "Eating out")).toMatchObject({
      budget: 6000,
      spent: 7600,
      remaining: -1600,
      percent: 127,
      status: "over",
    });
  });

  it("uses ok below 85%, warning from 85% to 100% inclusive, over above 100%", () => {
    expect(budgetStatus(8499, 10000)).toBe("ok");
    expect(budgetStatus(8500, 10000)).toBe("warning");
    expect(budgetStatus(10000, 10000)).toBe("warning");
    expect(budgetStatus(10001, 10000)).toBe("over");
  });

  it("carries a November budget into December until it changes, without rewriting November", async () => {
    expect((await find("2026-12", "Groceries"))!.budget).toBe(30000);
    expect((await put({ categoryId: cat("Groceries"), amount: 35000, fromMonth: "2026-12" })).status).toBe(200);
    expect((await find("2026-12", "Groceries"))!.budget).toBe(35000);
    expect((await find("2026-11", "Groceries"))!.budget).toBe(30000);
    expect((await find("2027-03", "Groceries"))!.budget).toBe(35000);
    expect(await find("2026-10", "Groceries")).toBeUndefined();
  });

  it("refuses a budget of zero or less", async () => {
    for (const amount of [-100, 0]) {
      const res = await put({ categoryId: cat("Transport"), amount, fromMonth: "2026-11" });
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: "Budget must be greater than 0" });
    }
  });

  it("refuses another user's category", async () => {
    const res = await put({ categoryId: e.seeded.bor.categories["Groceries"], amount: 1000, fromMonth: "2026-11" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Unknown category" });
  });

  it("never counts transfers or income towards spent (US-016)", async () => {
    const before = (await find("2026-11", "Groceries"))!.spent;
    const add = async (account: string, amount: number) =>
      (
        await (
          await jsonRequest(e.app, "POST", "/api/transactions", cookie, {
            accountId: e.seeded.ana.accounts[account],
            date: "2026-11-27",
            amount,
            description: "Groceries money moved",
            categoryId: cat("Groceries"),
          })
        ).json()
      ).id;
    const out = await add("Revolut EUR", -5000);
    const into = await add("Cash", 5000);
    await jsonRequest(e.app, "POST", `/api/transactions/${out}/mark-transfer`, cookie, { counterpartId: into });
    // A refund in the category is income, not negative spending.
    await jsonRequest(e.app, "POST", "/api/transactions", cookie, {
      accountId: e.seeded.ana.accounts["Revolut EUR"],
      date: "2026-11-28",
      amount: 1500,
      description: "Lidl refund",
      categoryId: cat("Groceries"),
    });
    expect((await find("2026-11", "Groceries"))!.spent).toBe(before);
  });
});
