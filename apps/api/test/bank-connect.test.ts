import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptSecret } from "../src/crypto";
import { accounts, bankConnections, transactions } from "../src/db/schema";
import { TEST_BANK_TOKEN_KEY } from "./helpers/app";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";
import { MockEnableBanking } from "./mocks/enable-banking";

describe("connecting a bank", () => {
  let e: SeededEnv;
  let cookie: string;
  const mock = new MockEnableBanking();
  const start = async (platform?: "web" | "native") => {
    const res = await jsonRequest(e.app, "POST", "/api/bank/connections", cookie, { institutionId: "SI:Revolut", platform });
    const body = await res.json();
    return { res, body, state: new URL(body.authUrl).searchParams.get("state")! };
  };
  const callback = (query: string) => e.app.request(`/api/bank/callback?${query}`, { redirect: "manual" });
  const connectionByState = async (state: string) =>
    (await e.t.db.select().from(bankConnections).where(eq(bankConnections.state, state)))[0]!;

  beforeAll(async () => {
    e = await startSeeded({ bank: mock });
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("lists institutions from the provider", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/institutions?country=SI", cookie);
    expect(res.status).toBe(200);
    const { items } = await res.json();
    expect(items).toContainEqual({ id: "SI:Revolut", name: "Revolut", logo: expect.any(String) });
  });

  it("starts a connection: pending row, random 32-byte state, provider auth URL", async () => {
    const a = await start();
    const b = await start();
    expect(a.res.status).toBe(200);
    expect(new URL(a.body.authUrl).host).toBe("mock-bank.example.test");
    const row = await connectionByState(a.state);
    expect(row).toMatchObject({ status: "pending", userId: e.seeded.ana.id, institutionId: "SI:Revolut" });
    expect(row.state).toMatch(/^[0-9a-f]{64}$/); // 32 bytes
    expect(a.state).not.toBe(b.state);
    const startCall = mock.callsTo("startAuth").at(-1)!.args[0] as { redirectUrl: string; validUntil: Date };
    expect(startCall.redirectUrl).toBe("https://rovia.net/api/bank/callback");
  });

  it("completes the callback: active, valid_until from the provider, one account per bank account", async () => {
    const { state } = await start();
    const res = await callback(`code=ok-code&state=${state}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/settings/banks?connected=1");
    const row = await connectionByState(state);
    expect(row.status).toBe("active");
    const days = (row.validUntil!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(179);
    expect(days).toBeLessThanOrEqual(180);
    const created = await e.t.db.select().from(accounts).where(eq(accounts.bankConnectionId, row.id));
    expect(created.map((a) => [a.name, a.currency]).sort()).toEqual([
      ["Revolut EUR (bank)", "EUR"],
      ["Revolut USD (bank)", "USD"],
    ]);
  });

  it("sends native clients back to the app", async () => {
    const { state } = await start("native");
    const res = await callback(`code=ok-code&state=${state}`);
    expect(res.headers.get("location")).toBe("moneytracker://bank/connected");
  });

  it("refuses an unknown or reused state with 400 and creates nothing", async () => {
    const before = (await e.t.db.select().from(accounts)).length;
    expect((await callback("code=ok-code&state=" + "0".repeat(64))).status).toBe(400);
    const { state } = await start();
    expect((await callback(`code=ok-code&state=${state}`)).status).toBe(302);
    const afterFirst = (await e.t.db.select().from(accounts)).length;
    expect(afterFirst).toBe(before + 2);
    expect((await callback(`code=ok-code&state=${state}`)).status).toBe(400);
    expect((await e.t.db.select().from(accounts)).length).toBe(afterFirst);
  });

  it("marks a cancelled consent as failed", async () => {
    const { state } = await start();
    const res = await callback(`error=access_denied&state=${state}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/settings/banks?error=cancelled");
    expect((await connectionByState(state)).status).toBe("failed");
  });

  it("stores the provider session id encrypted, never in clear", async () => {
    const { state } = await start();
    await callback(`code=ok-code&state=${state}`);
    const row = await connectionByState(state);
    const sessionId = mock.sessionIds.at(-1)!;
    expect(row.sessionEnc).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain(sessionId);
    expect(decryptSecret(row.sessionEnc!, TEST_BANK_TOKEN_KEY)).toBe(sessionId);
  });

  it("revokes at the provider on delete and keeps the transactions", async () => {
    const { state } = await start();
    await callback(`code=ok-code&state=${state}`);
    const row = await connectionByState(state);
    const sessionId = decryptSecret(row.sessionEnc!, TEST_BANK_TOKEN_KEY);
    const [acc] = await e.t.db.select().from(accounts).where(eq(accounts.bankConnectionId, row.id));
    await e.t.db.insert(transactions).values({
      userId: e.seeded.ana.id,
      accountId: acc!.id,
      date: "2026-11-20",
      amountMinor: -500,
      currency: acc!.currency,
      description: "Synced earlier",
      source: "bank",
    });

    expect((await jsonRequest(e.app, "DELETE", `/api/bank/connections/${row.id}`, await e.as("bor"))).status).toBe(404);
    const res = await jsonRequest(e.app, "DELETE", `/api/bank/connections/${row.id}`, cookie);
    expect(res.status).toBe(204);
    expect(mock.revoked).toContain(sessionId);
    expect((await connectionByState(state)).status).toBe("revoked");
    const kept = await e.t.db.select().from(transactions).where(and(eq(transactions.accountId, acc!.id)));
    expect(kept).toHaveLength(1);
  });

  it("lists the user's connections without secrets", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/bank/connections", cookie);
    const { items } = await res.json();
    expect(items.length).toBeGreaterThan(0);
    expect(Object.keys(items[0]).sort()).toEqual(["id", "institutionId", "institutionName", "lastSyncedAt", "status", "validUntil"]);
  });
});
