import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accounts, transactions } from "../src/db/schema";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("transaction list: filters, search, pagination", () => {
  let e: SeededEnv;
  let cookie: string;
  const list = async (query: string) => {
    const res = await jsonRequest(e.app, "GET", `/api/transactions?${query}`, cookie);
    return { status: res.status, body: await res.json() };
  };

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("returns November's 20 transactions newest first", async () => {
    const { status, body } = await list("month=2026-11");
    expect(status).toBe(200);
    expect(body.items).toHaveLength(20);
    const dates = body.items.map((t: { date: string }) => t.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(dates[0]).toBe("2026-11-26");
    expect(body.nextCursor).toBeNull();
  });

  it("filters by category: Groceries → 6", async () => {
    const { body } = await list(`month=2026-11&category=${e.seeded.ana.categories["Groceries"]}`);
    expect(body.items).toHaveLength(6);
    expect(new Set(body.items.map((t: { categoryName: string }) => t.categoryName))).toEqual(new Set(["Groceries"]));
  });

  it("filters by account: Revolut USD → 2", async () => {
    const { body } = await list(`month=2026-11&account=${e.seeded.ana.accounts["Revolut USD"]}`);
    expect(body.items).toHaveLength(2);
  });

  it("searches ignoring case: MERCATOR → 3", async () => {
    const { body } = await list("month=2026-11&q=MERCATOR");
    expect(body.items).toHaveLength(3);
  });

  it("finds the long-name merchant: zelo dolgim → 1", async () => {
    const { body } = await list(`month=2026-11&q=${encodeURIComponent("zelo dolgim")}`);
    expect(body.items).toHaveLength(1);
  });

  it("ignores diacritics in the search", async () => {
    const { body } = await list(`month=2026-11&q=${encodeURIComponent("csz")}`);
    expect(body.items).toHaveLength(1);
  });

  it("returns 0 with 200 for zzzz", async () => {
    const { status, body } = await list("month=2026-11&q=zzzz");
    expect(status).toBe(200);
    expect(body.items).toHaveLength(0);
  });

  it("treats % and _ in the search literally", async () => {
    expect((await list("month=2026-11&q=%25")).body.items).toHaveLength(0);
  });

  it("combines filters with AND", async () => {
    const { body } = await list(`month=2026-11&q=lidl&category=${e.seeded.ana.categories["Groceries"]}`);
    expect(body.items).toHaveLength(2);
  });

  it("rejects an unknown category with 422", async () => {
    const bad = await list("month=2026-11&category=not-a-uuid");
    expect(bad.status).toBe(422);
    expect(bad.body).toEqual({ error: "Unknown category" });
    const bors = await list(`month=2026-11&category=${e.seeded.bor.categories["Groceries"]}`);
    expect(bors.status).toBe(422);
    expect(bors.body).toEqual({ error: "Unknown category" });
  });

  it("pages 120 transactions in one month as 50 + 50 + 20 with no duplicates", async () => {
    const [acc] = await e.t.db
      .insert(accounts)
      .values({ userId: e.seeded.ana.id, name: "Bulk", currency: "EUR" })
      .returning({ id: accounts.id });
    await e.t.db.insert(transactions).values(
      Array.from({ length: 120 }, (_, i) => ({
        userId: e.seeded.ana.id,
        accountId: acc!.id,
        // Several rows share each date, so the cursor must break ties.
        date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`,
        amountMinor: -(i + 1),
        currency: "EUR",
        description: `Bulk ${i}`,
        source: "manual",
      })),
    );

    const p1 = (await list("month=2027-01")).body;
    expect(p1.items).toHaveLength(50);
    expect(p1.nextCursor).toEqual(expect.any(String));
    const p2 = (await list(`month=2027-01&cursor=${encodeURIComponent(p1.nextCursor)}`)).body;
    expect(p2.items).toHaveLength(50);
    expect(p2.nextCursor).toEqual(expect.any(String));
    const p3 = (await list(`month=2027-01&cursor=${encodeURIComponent(p2.nextCursor)}`)).body;
    expect(p3.items).toHaveLength(20);
    expect(p3.nextCursor).toBeNull();

    const all = [...p1.items, ...p2.items, ...p3.items];
    expect(new Set(all.map((t: { id: string }) => t.id)).size).toBe(120);
    const dates = all.map((t: { date: string }) => t.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("rejects a malformed cursor with 422", async () => {
    const { status } = await list("month=2026-11&cursor=garbage");
    expect(status).toBe(422);
  });
});
