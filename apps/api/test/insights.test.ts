import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { InsightPayload } from "@money/core";
import { aiConfig } from "../src/ai/config";
import { MockAiProvider, type AnalystInput } from "../src/ai/mock";
import { createTestApp, createVerifiedUser, type TestApp } from "./helpers/app";
import { pollJson } from "./helpers/ai";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("AI insights and ask", () => {
  let e: SeededEnv;
  let mock: MockAiProvider;
  let ana: string;
  const insightCalls = () => mock.calls.filter((c) => c.task === "insights");
  const get = (month: string, cookie = ana, app: TestApp = e.app) => jsonRequest(app, "GET", `/api/insights?month=${month}`, cookie);
  const settled = (month: string, cookie = ana) =>
    pollJson(e.app, cookie, `/api/insights?month=${month}`, (b) => b.status !== "pending");
  const ask = (body: unknown, cookie = ana, app: TestApp = e.app) => jsonRequest(app, "POST", "/api/insights/ask", cookie, body);

  beforeAll(async () => {
    mock = new MockAiProvider();
    e = await startSeeded({ ai: { provider: mock, config: aiConfig() } });
    ana = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("answers 503 on every AI route when AI is off, and /ai/status says so", async () => {
    const off = createTestApp(e.t.db).app;
    const unavailable = { error: "Smart features are turned off on this server.", code: "AI_UNAVAILABLE" };
    for (const res of [
      await get("2026-11", ana, off),
      await jsonRequest(off, "POST", "/api/insights/refresh", ana, { month: "2026-11" }),
      await ask({ question: "Where can I save?" }, ana, off),
      await jsonRequest(off, "POST", "/api/ai/consent", ana),
    ]) {
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual(unavailable);
    }
    expect(await (await jsonRequest(off, "GET", "/api/ai/status", ana)).json()).toMatchObject({ enabled: false });
  });

  it("needs consent", async () => {
    const res = await get("2026-11");
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("AI_CONSENT_REQUIRED");
    expect((await ask({ question: "Where can I save?" })).status).toBe(403);
    expect((await jsonRequest(e.app, "POST", "/api/ai/consent", ana)).status).toBe(200);
  });

  it("generates insights in the background, then serves them from the cache", async () => {
    const first = await get("2026-11");
    expect(first.status).toBe(202);
    expect(await first.json()).toEqual({ status: "pending", month: "2026-11" });
    const { status, body } = await settled("2026-11");
    expect(status).toBe(200);
    expect(body).toMatchObject({ status: "ready", month: "2026-11", stale: false });
    const insights = body.insights as { headline: string; tips: unknown[]; subscriptions: unknown[] };
    expect(insights.headline).toBe("Housing was your biggest spend");
    expect(insights.tips).toHaveLength(3);
    expect(insightCalls()).toHaveLength(1);

    const again = await (await get("2026-11")).json();
    expect(again).toMatchObject({ status: "ready", stale: false });
    expect(insightCalls()).toHaveLength(1);
  });

  it("sends only the aggregate: Ana's €1,200.30, USD at 1.15, no account names, ids, emails or notes", () => {
    const { payload } = insightCalls()[0]!.input as AnalystInput;
    expect(payload.totals.spent).toBe(120030);
    expect(payload.largest).toContainEqual({ date: "2026-11-15", merchant: "amazon", amount: 11303, category: "Shopping" });
    const text = JSON.stringify(payload);
    expect(text).not.toMatch(/Revolut|"Cash"|@example\.test|account|"id"|note/i);
    for (const id of [...Object.values(e.seeded.ana.accounts), ...e.seeded.ana.transactions.map((t) => t.id), e.seeded.ana.id]) {
      expect(text).not.toContain(id);
    }
    expect(insightCalls()[0]!.prompt).toContain(text);
    expect(insightCalls()[0]!.prompt).not.toContain("ana@example.test");
  });

  it("marks the cache stale on new data and regenerates only on Refresh", async () => {
    await jsonRequest(e.app, "POST", "/api/transactions", ana, {
      accountId: e.seeded.ana.accounts["Cash"],
      date: "2026-11-27",
      amount: -450,
      description: "Coffee",
    });
    expect(await (await get("2026-11")).json()).toMatchObject({ status: "ready", stale: true });
    expect(insightCalls()).toHaveLength(1);

    const refresh = await jsonRequest(e.app, "POST", "/api/insights/refresh", ana, { month: "2026-11" });
    expect(refresh.status).toBe(202);
    expect(await refresh.json()).toMatchObject({ status: "pending" });
    const { body } = await settled("2026-11");
    expect(body).toMatchObject({ status: "ready", stale: false });
    expect(insightCalls()).toHaveLength(2);
    expect((insightCalls()[1]!.input as AnalystInput).payload.totals.spent).toBe(120480);
  });

  it("returns empty for a month without spending, and 422 for an invalid or future month", async () => {
    const before = mock.calls.length;
    expect(await (await get("2026-01")).json()).toEqual({ status: "empty", month: "2026-01" });
    expect(mock.calls.length).toBe(before);
    for (const m of ["2026-13", "2099-01", "nope"]) {
      const res = await get(m);
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error: "Enter a valid month" });
    }
  });

  it("stores a failure after a bad reply and its retry, and doesn't retry on GET for 10 minutes", async () => {
    mock.failNext("bad_output").failNext("bad_output");
    expect((await get("2026-10")).status).toBe(202);
    const { status, body } = await settled("2026-10");
    expect(status).toBe(200);
    expect(body).toEqual({
      status: "failed",
      month: "2026-10",
      error: "Claude's answer didn't make sense. Try again.",
      errorCode: "AI_BAD_OUTPUT",
    });
    const calls = mock.calls.length;
    expect(await (await get("2026-10")).json()).toMatchObject({ status: "failed" });
    expect(mock.calls.length).toBe(calls);
  });

  describe("ask", () => {
    it("answers with tappable categories resolved to the user's ids", async () => {
      const res = await ask({ month: "2026-11", question: "Where can I save?" });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        answer: "You spent €650.00 on Housing in November 2026.",
        categories: [{ id: e.seeded.ana.categories["Housing"], name: "Housing", color: "#6a4ce2" }],
      });
      const last = mock.calls.at(-1)!;
      expect(last.task).toBe("ask");
      expect(last.prompt).toContain("<question>\nWhere can I save?\n</question>");
    });

    it("validates the question", async () => {
      const copy = { error: "Ask a question in a few words (up to 300 characters)" };
      for (const question of ["", "  ", "ab", "x".repeat(301), 42]) {
        const res = await ask({ question });
        expect(res.status).toBe(422);
        expect(await res.json()).toEqual(copy);
      }
    });

    it("maps a timeout to 504 and an exhausted pool to 503 AI_BUSY", async () => {
      mock.failNext("timeout");
      const t = await ask({ month: "2026-11", question: "What changed?" });
      expect(t.status).toBe(504);
      expect(await t.json()).toEqual({ error: "Claude took too long. Try a smaller file.", code: "AI_TIMEOUT" });
      mock.failNext("exhausted");
      const x = await ask({ month: "2026-11", question: "What changed?" });
      expect(x.status).toBe(503);
      expect(await x.json()).toEqual({ error: "Claude is busy right now. Try again in a few minutes.", code: "AI_BUSY" });
    });

    it("reserves quota before the run, so parallel asks can't pass the limit", async () => {
      const limited = createTestApp(e.t.db, {
        ai: { provider: new MockAiProvider({ delayMs: 200 }), config: aiConfig({ limits: { importsPerDay: 20, asksPerDay: 2, refreshesPerDay: 1 } }) },
      }).app;
      const cookie = await createVerifiedUser(limited, e.t.db, "ask-race@example.test");
      await jsonRequest(limited, "POST", "/api/ai/consent", cookie);
      const res = await Promise.all(Array.from({ length: 5 }, () => ask({ question: "Where can I save?" }, cookie, limited)));
      expect(res.map((r) => r.status).sort()).toEqual([200, 200, 429, 429, 429]);
    });

    it("is rate-limited per day", async () => {
      const limited = createTestApp(e.t.db, {
        ai: { provider: new MockAiProvider(), config: aiConfig({ limits: { importsPerDay: 20, asksPerDay: 1, refreshesPerDay: 1 } }) },
      }).app;
      const cookie = await createVerifiedUser(limited, e.t.db, "asker@example.test");
      await jsonRequest(limited, "POST", "/api/ai/consent", cookie);
      expect((await ask({ question: "Where can I save?" }, cookie, limited)).status).toBe(200);
      const second = await ask({ question: "Where can I save?" }, cookie, limited);
      expect(second.status).toBe(429);
      expect((await second.json()).code).toBe("RATE_LIMITED");
      expect(Number(second.headers.get("retry-after"))).toBeGreaterThan(0);
    });
  });

  it("counts GET auto-generation against the daily limit", async () => {
    const limited = createTestApp(e.t.db, {
      ai: { provider: new MockAiProvider(), config: aiConfig({ limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 1 } }) },
    }).app;
    const cookie = await createVerifiedUser(limited, e.t.db, "insights-limit@example.test");
    await jsonRequest(limited, "POST", "/api/ai/consent", cookie);
    const acc = await (await jsonRequest(limited, "POST", "/api/accounts", cookie, { name: "Cash", currency: "EUR", openingBalance: 0 })).json();
    for (const date of ["2026-10-05", "2026-11-05"]) {
      await jsonRequest(limited, "POST", "/api/transactions", cookie, { accountId: acc.id, date, amount: -1000, description: "Lunch" });
    }
    expect((await get("2026-11", cookie, limited)).status).toBe(202);
    await pollJson(limited, cookie, "/api/insights?month=2026-11", (b) => b.status !== "pending");
    const older = await get("2026-10", cookie, limited);
    expect(older.status).toBe(200);
    expect(await older.json()).toEqual({
      status: "failed",
      month: "2026-10",
      error: "You've reached today's limit. Try again tomorrow.",
      errorCode: "RATE_LIMITED",
    });
  });

  it("never serves Ana's cached insights to Bor; he gets his own", async () => {
    const bor = await e.as("bor");
    await jsonRequest(e.app, "POST", "/api/ai/consent", bor);
    expect((await get("2026-11", bor)).status).toBe(202);
    const { body } = await settled("2026-11", bor);
    expect((body.insights as { headline: string }).headline).toBe("Groceries was your biggest spend");
    const payload = (insightCalls().at(-1)!.input as AnalystInput).payload as InsightPayload;
    expect(payload.totals.spent).toBe(17900);
    expect(JSON.stringify(body)).not.toContain("Housing");
  });
});
