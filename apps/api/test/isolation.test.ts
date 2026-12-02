import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../src/db/client";
import { transactions } from "../src/db/schema";
import { createTestApp } from "./helpers/app";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

/** The registered route table, read at collection time (the database is never touched). */
const registered = createTestApp(createDb("postgres://unused@127.0.0.1:1/unused"))
  .app.routes.filter((r) => r.method !== "ALL")
  .map((r) => ({ method: r.method, path: r.path }));
const isRegistered = (method: string, path: string) => registered.some((r) => r.method === method && r.path === path);

/**
 * Every route the API registers, and who may call it. A route that is registered but
 * missing here fails the test, so new routes must be added (and isolation-checked).
 */
const ROUTES: { method: string; path: string; access: "public" | "user" }[] = [
  { method: "GET", path: "/api/health", access: "public" },
  { method: "GET", path: "/api/auth/*", access: "public" },
  { method: "POST", path: "/api/auth/*", access: "public" },
  { method: "GET", path: "/api/bank/callback", access: "public" },
  { method: "GET", path: "/api/me", access: "user" },
  { method: "PATCH", path: "/api/me", access: "user" },
  { method: "GET", path: "/api/accounts", access: "user" },
  { method: "POST", path: "/api/accounts", access: "user" },
  { method: "GET", path: "/api/accounts/:id", access: "user" },
  { method: "PATCH", path: "/api/accounts/:id", access: "user" },
  { method: "DELETE", path: "/api/accounts/:id", access: "user" },
  { method: "GET", path: "/api/transactions", access: "user" },
  { method: "POST", path: "/api/transactions", access: "user" },
  { method: "GET", path: "/api/transactions/:id", access: "user" },
  { method: "PATCH", path: "/api/transactions/:id", access: "user" },
  { method: "DELETE", path: "/api/transactions/:id", access: "user" },
  { method: "POST", path: "/api/transactions/:id/mark-transfer", access: "user" },
  { method: "GET", path: "/api/categories", access: "user" },
  { method: "POST", path: "/api/categories", access: "user" },
  { method: "PATCH", path: "/api/categories/:id", access: "user" },
  { method: "DELETE", path: "/api/categories/:id", access: "user" },
  { method: "POST", path: "/api/imports/revolut-csv", access: "user" },
  { method: "GET", path: "/api/institutions", access: "user" },
  { method: "GET", path: "/api/bank/connections", access: "user" },
  { method: "POST", path: "/api/bank/connections", access: "user" },
  { method: "POST", path: "/api/bank/connections/:id/sync", access: "user" },
  { method: "DELETE", path: "/api/bank/connections/:id", access: "user" },
  { method: "GET", path: "/api/budgets", access: "user" },
  { method: "PUT", path: "/api/budgets", access: "user" },
  { method: "GET", path: "/api/summary", access: "user" },
  { method: "GET", path: "/api/streak", access: "user" },
  { method: "GET", path: "/api/recurring", access: "user" },
  { method: "PATCH", path: "/api/recurring/:id", access: "user" },
  { method: "GET", path: "/api/export.csv", access: "user" },
  { method: "GET", path: "/api/ai/status", access: "user" },
  { method: "POST", path: "/api/ai/consent", access: "user" },
  { method: "POST", path: "/api/imports/smart", access: "user" },
  { method: "GET", path: "/api/imports/smart", access: "user" },
  { method: "GET", path: "/api/imports/smart/:id", access: "user" },
  { method: "POST", path: "/api/imports/smart/:id/commit", access: "user" },
  { method: "DELETE", path: "/api/imports/smart/:id", access: "user" },
  { method: "GET", path: "/api/insights", access: "user" },
  { method: "POST", path: "/api/insights/refresh", access: "user" },
  { method: "POST", path: "/api/insights/ask", access: "user" },
];

/** The list routes that must return only the caller's records (PRD US-003). */
const LIST_ROUTES: { path: string; route: string; ownIds: (e: SeededEnv) => string[] }[] = [
  { route: "/api/accounts", path: "/api/accounts", ownIds: (e) => Object.values(e.seeded.ana.accounts) },
  { route: "/api/transactions", path: "/api/transactions?month=2026-11", ownIds: (e) => e.seeded.ana.transactions.filter((t) => t.date.startsWith("2026-11")).map((t) => t.id) },
  { route: "/api/categories", path: "/api/categories", ownIds: (e) => Object.values(e.seeded.ana.categories) },
  { route: "/api/budgets", path: "/api/budgets?month=2026-11", ownIds: () => [] },
  { route: "/api/summary", path: "/api/summary?month=2026-11", ownIds: () => [] },
  { route: "/api/recurring", path: "/api/recurring", ownIds: () => [] },
  { route: "/api/bank/connections", path: "/api/bank/connections", ownIds: () => [] },
  { route: "/api/export.csv", path: "/api/export.csv", ownIds: () => [] },
  { route: "/api/imports/smart", path: "/api/imports/smart", ownIds: () => [] },
];

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

describe("per-user data isolation", () => {
  let e: SeededEnv;
  const borIds = () => [
    e.seeded.bor.id,
    ...Object.values(e.seeded.bor.accounts),
    ...Object.values(e.seeded.bor.categories),
    ...e.seeded.bor.transactions.map((t) => t.id),
  ];
  const borTx = (description: string) => e.seeded.bor.transactions.find((t) => t.description === description)!;

  beforeAll(async () => {
    e = await startSeeded();
  });
  afterAll(async () => {
    await e.close();
  });

  it("knows every registered route (add new routes to ROUTES)", () => {
    const known = new Set(ROUTES.map((r) => `${r.method} ${r.path}`));
    const unknown = registered.map((r) => `${r.method} ${r.path}`).filter((r) => !known.has(r));
    expect(unknown).toEqual([]);
  });

  it("returns exactly Ana's 20 November transactions and never Bor's Mercator -9900", async () => {
    const res = await jsonRequest(e.app, "GET", "/api/transactions?month=2026-11", await e.as("ana"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(20);
    expect(
      body.items.filter((t: { description: string; amount: number }) => t.description === "Mercator" && t.amount === -9900),
    ).toHaveLength(0);
  });

  it("answers GET, PATCH and DELETE on Bor's transactions with 404 and leaves them unchanged", async () => {
    const cookie = await e.as("ana");
    for (const t of e.seeded.bor.transactions) {
      const [before] = await e.t.db.select().from(transactions).where(eq(transactions.id, t.id));
      expect((await jsonRequest(e.app, "GET", `/api/transactions/${t.id}`, cookie)).status).toBe(404);
      expect((await jsonRequest(e.app, "PATCH", `/api/transactions/${t.id}`, cookie, { note: "hacked", amount: -1 })).status).toBe(404);
      expect((await jsonRequest(e.app, "DELETE", `/api/transactions/${t.id}`, cookie)).status).toBe(404);
      const [after] = await e.t.db.select().from(transactions).where(eq(transactions.id, t.id));
      expect(after).toEqual(before);
    }
  });

  it("answers GET, PATCH and DELETE on Bor's account with 404", async () => {
    const cookie = await e.as("ana");
    const id = e.seeded.bor.accounts["Revolut EUR"]!;
    expect((await jsonRequest(e.app, "GET", `/api/accounts/${id}`, cookie)).status).toBe(404);
    expect((await jsonRequest(e.app, "PATCH", `/api/accounts/${id}`, cookie, { name: "Mine now" })).status).toBe(404);
    expect((await jsonRequest(e.app, "DELETE", `/api/accounts/${id}`, cookie)).status).toBe(404);
  });

  it("answers POST /transactions on Bor's account with 404 and creates nothing", async () => {
    const borAccount = e.seeded.bor.accounts["Revolut EUR"]!;
    const before = await e.t.db.select().from(transactions).where(eq(transactions.accountId, borAccount));
    const res = await jsonRequest(e.app, "POST", "/api/transactions", await e.as("ana"), {
      accountId: borAccount,
      date: "2026-11-22",
      amount: -450,
      description: "Coffee",
    });
    expect(res.status).toBe(404);
    const after = await e.t.db.select().from(transactions).where(eq(transactions.accountId, borAccount));
    expect(after).toHaveLength(before.length);
    expect(borTx("Mercator").amount).toBe(-9900);
  });

  // Routes built by later stories are skipped until they exist; the route-list test above
  // then forces them through this check.
  describe.each(LIST_ROUTES)("$route returns only Ana's records", (r) => {
    it.skipIf(!isRegistered("GET", r.route))("contains no record of Bor", async () => {
      const res = await jsonRequest(e.app, "GET", r.path, await e.as("ana"));
      expect(res.status).toBe(200);
      const text = await res.text();
      const ids = new Set(text.match(UUID) ?? []);
      for (const id of borIds()) expect(ids.has(id)).toBe(false);
      for (const id of r.ownIds(e)) expect(ids.has(id)).toBe(true);
      // Bor's Mercator amount, as a value (not a UUID segment such as "…-9900-…").
      expect(text).not.toMatch(/(?<![0-9a-f])-(9900|99\.00)(?![0-9-])/i);
    });
  });

  it("answers every protected route with 401 without a session", async () => {
    const someId = "00000000-0000-4000-8000-000000000000";
    const protectedRoutes = registered.filter((r) => ROUTES.find((k) => k.method === r.method && k.path === r.path)?.access === "user");
    expect(protectedRoutes.length).toBeGreaterThan(0);
    for (const r of protectedRoutes) {
      const res = await jsonRequest(e.app, r.method, r.path.replace(":id", someId), null, r.method === "GET" ? undefined : {});
      expect({ route: `${r.method} ${r.path}`, status: res.status }).toEqual({ route: `${r.method} ${r.path}`, status: 401 });
    }
  });
});
