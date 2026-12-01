import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("transfers between own accounts", () => {
  let e: SeededEnv;
  let cookie: string;
  const ana = () => e.seeded.ana;
  const add = async (account: string, amount: number, description: string) =>
    (
      await (
        await jsonRequest(e.app, "POST", "/api/transactions", cookie, {
          accountId: ana().accounts[account],
          date: "2026-11-25",
          amount,
          description,
        })
      ).json()
    ).id as string;
  const markTransfer = (id: string, counterpartId: string) =>
    jsonRequest(e.app, "POST", `/api/transactions/${id}/mark-transfer`, cookie, { counterpartId });

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("links two opposite-sign transactions on different accounts and flags both", async () => {
    const out = await add("Revolut EUR", -5000, "To cash");
    const into = await add("Cash", 5000, "From Revolut");
    const res = await markTransfer(out, into);
    expect(res.status).toBe(200);
    const rows = await e.t.db.select().from(transactions).where(inArray(transactions.id, [out, into]));
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[out]).toMatchObject({ isTransfer: 1, transferPairId: into });
    expect(byId[into]).toMatchObject({ isTransfer: 1, transferPairId: out });
  });

  it("refuses two transactions on the same account", async () => {
    const a = await add("Revolut EUR", -1000, "Out");
    const b = await add("Revolut EUR", 1000, "In");
    const res = await markTransfer(a, b);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "A transfer needs two different accounts" });
    const rows = await e.t.db.select().from(transactions).where(inArray(transactions.id, [a, b]));
    expect(rows.every((r) => r.isTransfer === 0 && r.transferPairId === null)).toBe(true);
  });

  it("refuses two transactions with the same sign", async () => {
    const a = await add("Revolut EUR", -1000, "Out");
    const b = await add("Cash", -1000, "Also out");
    const res = await markTransfer(a, b);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "A transfer needs one outgoing and one incoming transaction" });
  });

  it("answers a counterpart of another user with 404", async () => {
    const a = await add("Revolut EUR", -9900, "Out");
    const res = await markTransfer(a, e.seeded.bor.transactions[0]!.id);
    expect(res.status).toBe(404);
  });

  it("has the seed's EUR→USD exchange stored as a linked transfer", async () => {
    const legs = ana().transactions.filter((t) => t.description.startsWith("Exchanged"));
    expect(legs).toHaveLength(2);
    const rows = await e.t.db.select().from(transactions).where(inArray(transactions.id, legs.map((l) => l.id)));
    const [out, into] = [rows.find((r) => r.amountMinor === -20000)!, rows.find((r) => r.amountMinor === 23000)!];
    expect(out).toMatchObject({ isTransfer: 1, transferPairId: into.id, accountId: ana().accounts["Revolut EUR"] });
    expect(into).toMatchObject({ isTransfer: 1, transferPairId: out.id, accountId: ana().accounts["Revolut USD"] });
  });

  it("names the other account on each leg", async () => {
    const out = ana().transactions.find((t) => t.description === "Exchanged to USD")!;
    const res = await jsonRequest(e.app, "GET", `/api/transactions/${out.id}`, cookie);
    expect(await res.json()).toMatchObject({ isTransfer: true, transferAccountName: "Revolut USD" });
    const [row] = await e.t.db.select().from(transactions).where(eq(transactions.id, out.id));
    expect(row!.isTransfer).toBe(1);
  });
});
