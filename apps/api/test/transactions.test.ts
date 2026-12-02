import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("manual transactions", () => {
  let e: SeededEnv;
  let cookie: string;
  let bankTxId: string;
  const ana = () => e.seeded.ana;
  const valid = () => ({
    accountId: ana().accounts["Cash"],
    date: "2026-11-22",
    amount: -450,
    description: "Coffee",
    categoryId: ana().categories["Eating out"],
  });
  const post = (body: unknown) => jsonRequest(e.app, "POST", "/api/transactions", cookie, body);

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
    const [row] = await e.t.db
      .insert(transactions)
      .values({
        userId: ana().id,
        accountId: ana().accounts["Revolut EUR"]!,
        date: "2026-11-24",
        amountMinor: -1999,
        currency: "EUR",
        description: "Hofer",
        source: "bank",
      })
      .returning({ id: transactions.id });
    bankTxId = row!.id;
  });
  afterAll(async () => {
    await e.close();
  });

  it("creates a manual transaction that inherits the account currency", async () => {
    const res = await post(valid());
    expect(res.status).toBe(201);
    const body = await res.json();
    const [row] = await e.t.db.select().from(transactions).where(eq(transactions.id, body.id));
    expect(row).toMatchObject({ amountMinor: -450, currency: "EUR", source: "manual", categorySource: "user" });
    expect(row!.categoryId).toBe(ana().categories["Eating out"]);
  });

  it("rejects a zero amount", async () => {
    const res = await post({ ...valid(), amount: 0 });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Amount cannot be zero" });
  });

  it("rejects an impossible date", async () => {
    const res = await post({ ...valid(), date: "2026-13-01" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Enter a valid date" });
  });

  it("rejects a description over 200 characters", async () => {
    const res = await post({ ...valid(), description: "d".repeat(201) });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Description must be at most 200 characters" });
    expect((await post({ ...valid(), description: "d".repeat(200) })).status).toBe(201);
  });

  it("rejects a category that is not the user's", async () => {
    const res = await post({ ...valid(), categoryId: e.seeded.bor.categories["Groceries"] });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Unknown category" });
  });

  it("lets bank transactions change only category and note", async () => {
    const amount = await jsonRequest(e.app, "PATCH", `/api/transactions/${bankTxId}`, cookie, { amount: -500 });
    expect(amount.status).toBe(422);
    expect(await amount.json()).toEqual({ error: "Bank transactions can only change category and note" });

    const category = await jsonRequest(e.app, "PATCH", `/api/transactions/${bankTxId}`, cookie, {
      categoryId: ana().categories["Groceries"],
    });
    expect(category.status).toBe(200);
    expect((await category.json()).categoryName).toBe("Groceries");

    const note = await jsonRequest(e.app, "PATCH", `/api/transactions/${bankTxId}`, cookie, { note: "weekly shop" });
    expect(note.status).toBe(200);
    const [row] = await e.t.db.select().from(transactions).where(eq(transactions.id, bankTxId));
    expect(row).toMatchObject({ amountMinor: -1999, note: "weekly shop", categorySource: "user" });
  });

  it("edits every field of a manual transaction", async () => {
    const created = await (await post(valid())).json();
    const res = await jsonRequest(e.app, "PATCH", `/api/transactions/${created.id}`, cookie, {
      amount: -500,
      description: "Flat white",
      date: "2026-11-23",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ amount: -500, description: "Flat white", date: "2026-11-23" });
  });

  it("deletes manual transactions with 204 and refuses bank transactions with 422", async () => {
    const created = await (await post(valid())).json();
    expect((await jsonRequest(e.app, "DELETE", `/api/transactions/${created.id}`, cookie)).status).toBe(204);
    const bank = await jsonRequest(e.app, "DELETE", `/api/transactions/${bankTxId}`, cookie);
    expect(bank.status).toBe(422);
    expect(await bank.json()).toEqual({ error: "Bank transactions cannot be deleted" });
    expect(await e.t.db.select().from(transactions).where(eq(transactions.id, bankTxId))).toHaveLength(1);
  });
});
