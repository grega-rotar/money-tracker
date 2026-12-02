import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectRevolut } from "./helpers/bank";
import { postJson } from "./helpers/app";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";
import { MockEnableBanking } from "./mocks/enable-banking";
import { aiInsights, aiRuns, importDrafts } from "../src/db/schema";

const HEADER = "date,account,description,amount,currency,category,is_transfer,source,note";

describe("export and account deletion", () => {
  let e: SeededEnv;
  let mock: MockEnableBanking;
  let cookie: string;

  /** Row counts for one user in every table that has a user_id column. */
  async function countsFor(userId: string): Promise<Record<string, number>> {
    const tables = await e.t.db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'user_id' order by table_name`);
    const out: Record<string, number> = {};
    for (const { table_name } of tables.rows) {
      const r = await e.t.db.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(table_name)} where user_id = ${userId}`);
      out[table_name] = r.rows[0]!.n;
    }
    return out;
  }

  beforeAll(async () => {
    mock = new MockEnableBanking();
    e = await startSeeded({ bank: mock });
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("exports every transaction as CSV: 24 rows for Ana", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/export.csv", cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/csv/);
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="money-tracker-export\.csv"/);
    const lines = (await res.text()).trimEnd().split("\r\n");
    expect(lines[0]).toBe(HEADER);
    expect(lines).toHaveLength(25);
    expect(lines).toContain("2026-11-02,Revolut EUR,Mercator,-42.50,EUR,Groceries,0,manual,");
    expect(lines).toContain("2026-11-08,Revolut EUR,Exchanged to USD,-200.00,EUR,,1,manual,");
    expect(lines).toContain("2026-11-15,Revolut USD,Amazon,-129.99,USD,Shopping,0,manual,");
  });

  it("escapes commas and quotes", async () => {
    await jsonRequest(e.app, "POST", "/api/transactions", cookie, {
      accountId: e.seeded.ana.accounts["Cash"],
      date: "2026-11-29",
      amount: -1000,
      description: 'Trgovina "Pri Ani", d.o.o.',
    });
    const text = await (await jsonRequest(e.app, "GET", "/api/export.csv", cookie)).text();
    expect(text).toContain('2026-11-29,Cash,"Trgovina ""Pri Ani"", d.o.o.",-10.00,EUR,,0,manual,');
  });

  it("refuses deletion with a wrong password and deletes nothing", async () => {
    const before = await countsFor(e.seeded.ana.id);
    const res = await postJson(e.app, "/api/auth/delete-user", { password: "wrong-password-1" }, { cookie, origin: "https://rovia.net" });
    expect([400, 401]).toContain(res.status);
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.INVALID_PASSWORD.code);
    expect(await countsFor(e.seeded.ana.id)).toEqual(before);
  });

  it("deletes the user and every row they own, revoking bank connections first; Bor is untouched", async () => {
    await connectRevolut(e, cookie);
    // Smart import drafts, cached insights and the AI run log go with the user too.
    const userId = e.seeded.ana.id;
    await e.t.db.insert(importDrafts).values({
      userId,
      filename: "s.pdf",
      fileType: "pdf",
      fileSha256: "0",
      sizeBytes: 1,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await e.t.db.insert(aiInsights).values({ userId, month: "2026-11", status: "ready", inputHash: "0" });
    await e.t.db.insert(aiRuns).values({ userId, task: "ask", outcome: "ok", durationMs: 1 });
    const sessionIds = [...mock.sessionIds];
    const anaBefore = await countsFor(e.seeded.ana.id);
    expect(anaBefore.bank_connections).toBe(1);
    expect([anaBefore.import_drafts, anaBefore.ai_insights, anaBefore.ai_runs]).toEqual([1, 1, 1]);
    const borBefore = await countsFor(e.seeded.bor.id);

    const res = await postJson(e.app, "/api/auth/delete-user", { password: "correct-horse-9" }, { cookie, origin: "https://rovia.net" });
    expect(res.status).toBe(200);

    expect(mock.revoked).toEqual(sessionIds);
    const anaAfter = await countsFor(e.seeded.ana.id);
    expect(Object.keys(anaAfter).sort()).toEqual(Object.keys(anaBefore).sort());
    for (const [table, n] of Object.entries(anaAfter)) expect({ table, n }).toEqual({ table, n: 0 });
    const users = await e.t.db.execute<{ n: number }>(sql`select count(*)::int as n from users where id = ${e.seeded.ana.id}`);
    expect(users.rows[0]!.n).toBe(0);
    expect(await countsFor(e.seeded.bor.id)).toEqual(borBefore);
  });
});
