import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeProtectedHeader, exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { EnableBankingProvider } from "../src/bank/enable-banking";
import { ConsentExpiredError } from "../src/bank/provider";

// Response bodies follow the Enable Banking API reference schemas (no live calls).
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures/enable-banking", `${name}.json`), "utf8");

type Route = { status?: number; body: string };
let pem: string;
let publicKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256", { extractable: true });
  pem = await exportPKCS8(pair.privateKey);
  publicKey = pair.publicKey;
});

function client(routes: Record<string, Route | Route[]>) {
  const seen: { method: string; url: URL; auth: string }[] = [];
  const fetchFn = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    seen.push({ method, url, auth: new Headers(init?.headers).get("authorization") ?? "" });
    const key = `${method} ${url.pathname}${url.searchParams.has("continuation_key") ? `#${url.searchParams.get("continuation_key")}` : ""}`;
    const route = routes[key];
    if (!route) return new Response(`{"message":"no route ${key}"}`, { status: 404 });
    const r = Array.isArray(route) ? route.shift()! : route;
    return new Response(r.body, { status: r.status ?? 200 });
  }) as typeof fetch;
  return { eb: new EnableBankingProvider({ appId: "app-123", privateKeyPem: pem, fetch: fetchFn }), seen };
}

describe("Enable Banking client", () => {
  it("signs requests with an RS256 JWT for the application id, TTL within 24 h", async () => {
    const { eb, seen } = client({ "POST /sessions": { body: fixture("session-created") } });
    await eb.completeAuth("code-1");
    const token = seen[0]!.auth.replace(/^Bearer /, "");
    expect(decodeProtectedHeader(token)).toMatchObject({ alg: "RS256", kid: "app-123", typ: "JWT" });
    const { payload } = await jwtVerify(token, publicKey, { issuer: "enablebanking.com", audience: "api.enablebanking.com" });
    expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(86_400);
  });

  it("POST /sessions maps authorised accounts and consent end", async () => {
    const { eb } = client({ "POST /sessions": { body: fixture("session-created") } });
    const r = await eb.completeAuth("code-1");
    expect(r.sessionId).toBe("4f0c1d3e-6c1b-4b4e-9a53-2b1f3a4c5d6e");
    expect(r.validUntil.toISOString()).toBe("2027-05-30T10:00:00.000Z");
    expect(r.accounts).toEqual([
      { uid: "a1b2c3d4-0000-4000-8000-000000000001", currency: "EUR", name: "Main" },
      { uid: "a1b2c3d4-0000-4000-8000-000000000002", currency: "USD", name: null },
    ]);
  });

  it("GET /sessions/{id} lists account uids as strings and reads details per account", async () => {
    const { eb } = client({
      "GET /sessions/s-1": { body: fixture("session-get") },
      "GET /accounts/a1b2c3d4-0000-4000-8000-000000000001/details": { body: fixture("account-details-1") },
      "GET /accounts/a1b2c3d4-0000-4000-8000-000000000002/details": { body: fixture("account-details-2") },
    });
    expect(await eb.listAccounts("s-1")).toEqual([
      { uid: "a1b2c3d4-0000-4000-8000-000000000001", currency: "EUR", name: "Main" },
      { uid: "a1b2c3d4-0000-4000-8000-000000000002", currency: "USD", name: null },
    ]);
  });

  it("follows continuation keys across pages, including empty pages", async () => {
    const path = "/accounts/acc-1/transactions";
    const { eb, seen } = client({
      [`GET ${path}`]: { body: fixture("transactions-page1") },
      [`GET ${path}#page-2`]: { body: fixture("transactions-page2-empty") },
      [`GET ${path}#page-3`]: { body: fixture("transactions-page3") },
    });
    const txs = await eb.fetchTransactions("s-1", "acc-1", "2026-09-01");
    expect(seen.map((s) => s.url.searchParams.get("date_from"))).toEqual(["2026-09-01", "2026-09-01", "2026-09-01"]);
    expect(txs).toEqual([
      { id: "tx-1", bookingDate: "2026-11-02", amountMinor: -4250, currency: "EUR", description: "Mercator", status: "booked", isExchange: false },
      { id: "tx-2", bookingDate: "2026-11-03", amountMinor: 150000, currency: "EUR", description: "Employer d.o.o.", status: "booked", isExchange: false },
      { id: "tx-3", bookingDate: "2026-11-29", amountMinor: -20000, currency: "EUR", description: "Exchanged to USD", status: "pending", isExchange: true },
    ]);
  });

  it("stops when the API repeats a continuation key", async () => {
    const page = JSON.stringify({ transactions: [], continuation_key: "same" });
    const { eb, seen } = client({
      "GET /accounts/acc-1/transactions": { body: page },
      "GET /accounts/acc-1/transactions#same": [{ body: page }, { body: page }, { body: page }],
    });
    await expect(eb.fetchTransactions("s-1", "acc-1", "2026-09-01")).rejects.toThrow(/continuation key/);
    expect(seen.length).toBe(2);
  });

  it.each(["error-expired-session", "error-closed-session"])("maps %s to ConsentExpiredError", async (name) => {
    const status = JSON.parse(fixture(name)).code as number;
    const { eb } = client({ "GET /accounts/acc-1/transactions": { status, body: fixture(name) } });
    await expect(eb.fetchTransactions("s-1", "acc-1", "2026-09-01")).rejects.toBeInstanceOf(ConsentExpiredError);
  });

  it("does not treat an application auth failure (401 without a session code) as an expired consent", async () => {
    const { eb } = client({ "GET /accounts/acc-1/transactions": { status: 401, body: fixture("error-unauthorized") } });
    const err = await eb.fetchTransactions("s-1", "acc-1", "2026-09-01").catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ConsentExpiredError);
    expect(String(err)).toMatch(/401/);
  });
});
