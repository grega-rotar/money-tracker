import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bankConnections, transactions } from "../src/db/schema";
import { connectRevolut } from "./helpers/bank";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";
import { MockEnableBanking } from "./mocks/enable-banking";

describe("bank sync", () => {
  let e: SeededEnv;
  let cookie: string;
  let mock: MockEnableBanking;
  let conn: Awaited<ReturnType<typeof connectRevolut>>;
  const sync = () => jsonRequest(e.app, "POST", `/api/bank/connections/${conn.connection.id}/sync`, cookie);
  const bankRows = () =>
    e.t.db.select().from(transactions).where(and(eq(transactions.accountId, conn.eurAccount.id), eq(transactions.source, "bank")));
  const allowManualSync = () =>
    e.t.db
      .update(bankConnections)
      .set({ lastSyncedAt: new Date(Date.now() - 11 * 60_000) })
      .where(eq(bankConnections.id, conn.connection.id));

  beforeAll(async () => {
    mock = new MockEnableBanking();
    e = await startSeeded({ bank: mock });
    cookie = await e.as("ana");
    conn = await connectRevolut(e, cookie);
  });
  afterAll(async () => {
    await e.close();
  });

  it("stores the 10 booked rows of 12 (2 pending) as bank transactions", async () => {
    const res = await sync();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ added: 10 });
    const rows = await bankRows();
    expect(rows).toHaveLength(10);
    expect(rows.some((r) => ["Bolt", "Wolt"].includes(r.description))).toBe(false);
  });

  it("stores Revolut exchanges as transfers and categorises the rest", async () => {
    const rows = await bankRows();
    expect(rows.find((r) => r.description === "Exchanged to USD")!.isTransfer).toBe(1);
    expect(rows.find((r) => r.description === "Mercator")!).toMatchObject({
      categoryId: e.seeded.ana.categories["Groceries"],
      categorySource: "rule",
    });
  });

  it("adds only the 3 new rows on the next sync (13 total)", async () => {
    mock.advance();
    await allowManualSync();
    const res = await sync();
    expect(await res.json()).toEqual({ added: 3 });
    expect(await bankRows()).toHaveLength(13);
  });

  it("refuses a manual sync within 10 minutes, saying how long to wait", async () => {
    await e.t.db
      .update(bankConnections)
      .set({ lastSyncedAt: new Date(Date.now() - (3 * 60_000 + 10_000)) })
      .where(eq(bankConnections.id, conn.connection.id));
    const res = await sync();
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "Synced recently. Try again in 7 minutes." });
  });

  it("marks the connection expired when the consent ended, deleting nothing", async () => {
    const before = (await bankRows()).length;
    mock.expire();
    await allowManualSync();
    const res = await sync();
    expect(res.status).toBe(409);
    const [row] = await e.t.db.select().from(bankConnections).where(eq(bankConnections.id, conn.connection.id));
    expect(row!.status).toBe("expired");
    expect(await bankRows()).toHaveLength(before);
  });

  it("answers another user's connection with 404", async () => {
    const res = await jsonRequest(e.app, "POST", `/api/bank/connections/${conn.connection.id}/sync`, await e.as("bor"));
    expect(res.status).toBe(404);
  });
});

describe("bank sync dedupe against CSV imports", () => {
  let e: SeededEnv;
  let cookie: string;

  beforeAll(async () => {
    e = await startSeeded({ bank: new MockEnableBanking() });
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("upgrades a matching CSV row to source bank and keeps the user's category", async () => {
    const conn = await connectRevolut(e, cookie);
    // The same Mercator payment, imported from a statement into the bank account and
    // re-categorised by hand.
    const csv = [
      "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance",
      "CARD_PAYMENT,Current,2026-11-02 10:00:00,2026-11-02 10:00:01,MERCATOR,-42.50,0.00,EUR,COMPLETED,1.00",
    ].join("\n");
    const form = new FormData();
    form.append("accountId", conn.eurAccount.id);
    form.append("file", new Blob([csv], { type: "text/csv" }), "s.csv");
    await e.app.request("/api/imports/revolut-csv", { method: "POST", headers: { cookie }, body: form });
    const [imported] = await e.t.db.select().from(transactions).where(eq(transactions.accountId, conn.eurAccount.id));
    await jsonRequest(e.app, "PATCH", `/api/transactions/${imported!.id}`, cookie, { categoryId: e.seeded.ana.categories["Other"] });

    const res = await jsonRequest(e.app, "POST", `/api/bank/connections/${conn.connection.id}/sync`, cookie);
    expect(await res.json()).toEqual({ added: 9 });
    const mercators = (await e.t.db.select().from(transactions).where(eq(transactions.accountId, conn.eurAccount.id))).filter(
      (t) => t.description.toLowerCase() === "mercator",
    );
    expect(mercators).toHaveLength(1);
    expect(mercators[0]).toMatchObject({
      id: imported!.id,
      source: "bank",
      categoryId: e.seeded.ana.categories["Other"],
      categorySource: "user",
    });
  });
});
