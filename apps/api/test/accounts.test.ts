import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accounts } from "../src/db/schema";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("accounts", () => {
  let e: SeededEnv;
  let cookie: string;
  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  const post = (body: unknown) => jsonRequest(e.app, "POST", "/api/accounts", cookie, body);

  it("creates an account and stores the opening balance in minor units", async () => {
    const res = await post({ name: "Cash", currency: "EUR", openingBalance: 10000 });
    expect(res.status).toBe(201);
    const body = await res.json();
    const [row] = await e.t.db.select().from(accounts).where(eq(accounts.id, body.id));
    expect(row!.openingBalanceMinor).toBe(10000);
    expect(row!.currency).toBe("EUR");
  });

  it("rejects an unknown currency", async () => {
    const res = await post({ name: "Weird", currency: "XYZ", openingBalance: 0 });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Unknown currency" });
  });

  it("requires a name of at most 60 characters", async () => {
    const empty = await post({ name: "", currency: "EUR", openingBalance: 0 });
    expect(empty.status).toBe(422);
    expect(await empty.json()).toEqual({ error: "Name is required" });
    const long = await post({ name: "x".repeat(61), currency: "EUR", openingBalance: 0 });
    expect(long.status).toBe(422);
    expect(await long.json()).toEqual({ error: "Name must be at most 60 characters" });
    const sixty = await post({ name: "y".repeat(60), currency: "EUR", openingBalance: 0 });
    expect(sixty.status).toBe(201);
  });

  it("lists seeded balances: Cash 8800 and Revolut USD 10001", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/accounts", cookie);
    const { items } = await res.json();
    const byId = (id: string) => items.find((a: { id: string }) => a.id === id);
    expect(byId(e.seeded.ana.accounts["Cash"]!)).toMatchObject({ name: "Cash", balance: 8800, currency: "EUR" });
    expect(byId(e.seeded.ana.accounts["Revolut USD"]!)).toMatchObject({ name: "Revolut USD", balance: 10001, currency: "USD" });
  });

  it("refuses to delete an account that has transactions", async () => {
    const res = await jsonRequest(e.app, "DELETE", `/api/accounts/${e.seeded.ana.accounts["Cash"]}`, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Account has 1 transaction. Delete or move them first." });
  });

  it("deletes an empty account", async () => {
    const created = await (await post({ name: "Temp", currency: "EUR", openingBalance: 0 })).json();
    const res = await jsonRequest(e.app, "DELETE", `/api/accounts/${created.id}`, cookie);
    expect(res.status).toBe(204);
  });
});
