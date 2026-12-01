import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fxRates, transactions, users } from "../src/db/schema";
import { registerJobs, type Scheduler } from "../src/jobs";
import { FX_SCHEDULE, FX_URL, runFxJob } from "../src/services/fx";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

const frankfurter = (date: string, rates: Record<string, number>) =>
  vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify({ amount: 1, base: "EUR", date, rates }), { status: 200 }));

describe("FX rates and base currency", () => {
  let e: SeededEnv;
  let cookie: string;
  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("stores the ECB reference rates from Frankfurter", async () => {
    const fetchImpl = frankfurter("2026-11-27", { USD: 1.1532, GBP: 0.8411, JPY: 161.2 });
    await runFxJob(e.t.db, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledWith(FX_URL);
    expect(FX_URL).toBe("https://api.frankfurter.app/latest?from=EUR");
    const rows = await e.t.db.select().from(fxRates).where(eq(fxRates.date, "2026-11-27"));
    expect(Object.fromEntries(rows.map((r) => [r.currency, Number(r.ratePerEur)]))).toEqual({ USD: 1.1532, GBP: 0.8411, JPY: 161.2 });
    // Running again the same day replaces, not duplicates.
    await runFxJob(e.t.db, frankfurter("2026-11-27", { USD: 1.16 }) as unknown as typeof fetch);
    const usd = await e.t.db.select().from(fxRates).where(and(eq(fxRates.date, "2026-11-27"), eq(fxRates.currency, "USD")));
    expect(usd.map((r) => Number(r.ratePerEur))).toEqual([1.16]);
  });

  it("runs the job daily at 16:30 UTC", async () => {
    const scheduled: { expr: string; tz?: string; run: () => Promise<void> }[] = [];
    const scheduler: Scheduler = { schedule: (expr, run, opts) => void scheduled.push({ expr, run, tz: opts?.timezone }) };
    const fetchImpl = frankfurter("2026-11-30", { USD: 1.17 });
    registerJobs(scheduler, { db: e.t.db, fetch: fetchImpl as unknown as typeof fetch });
    const job = scheduled.find((s) => s.expr === FX_SCHEDULE);
    expect(FX_SCHEDULE).toBe("30 16 * * *");
    expect(job?.tz).toBe("UTC");
    await job!.run();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("converts with the rate of the transaction date, or the latest earlier one", async () => {
    await e.t.db.insert(fxRates).values([
      { date: "2026-12-11", currency: "USD", ratePerEur: "1.10" }, // Friday
      { date: "2026-12-14", currency: "USD", ratePerEur: "1.20" }, // Monday
    ]);
    const usd = e.seeded.ana.accounts["Revolut USD"]!;
    const add = async (date: string) =>
      (await (await jsonRequest(e.app, "POST", "/api/transactions", cookie, { accountId: usd, date, amount: -1100, description: `FX ${date}` })).json()).id;
    const sat = await add("2026-12-12");
    const mon = await add("2026-12-14");
    const get = async (id: string) => (await jsonRequest(e.app, "GET", `/api/transactions/${id}`, cookie)).json();
    expect(await get(sat)).toMatchObject({ amount: -1100, currency: "USD", baseAmount: -1000, baseCurrency: "EUR" }); // 11.00/1.10
    expect(await get(mon)).toMatchObject({ baseAmount: -917 }); // 11.00/1.20 = 9.1666
  });

  it("shows the seeded Amazon row as −US$129.99 ≈ −€113.03 and EUR rows without a base amount", async () => {
    const list = await (await jsonRequest(e.app, "GET", "/api/transactions?month=2026-11&q=amazon", cookie)).json();
    expect(list.items[0]).toMatchObject({ amount: -12999, currency: "USD", baseAmount: -11303, baseCurrency: "EUR" });
    const eur = await (await jsonRequest(e.app, "GET", "/api/transactions?month=2026-11&q=spar", cookie)).json();
    expect(eur.items[0]).toMatchObject({ currency: "EUR", baseAmount: null });
  });

  it("PATCH /me changes the base currency without touching stored amounts", async () => {
    const before = await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id));
    const res = await jsonRequest(e.app, "PATCH", "/api/me", cookie, { baseCurrency: "USD" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "ana@example.test", baseCurrency: "USD" });
    expect((await (await jsonRequest(e.app, "GET", "/api/me", cookie)).json()).baseCurrency).toBe("USD");
    const after = await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id));
    expect(after.map((t) => [t.id, t.amountMinor, t.currency])).toEqual(before.map((t) => [t.id, t.amountMinor, t.currency]));
    await jsonRequest(e.app, "PATCH", "/api/me", cookie, { baseCurrency: "EUR" });
  });

  it("PATCH /me refuses an unknown currency", async () => {
    const res = await jsonRequest(e.app, "PATCH", "/api/me", cookie, { baseCurrency: "ABC" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Unknown currency" });
    const [u] = await e.t.db.select().from(users).where(eq(users.id, e.seeded.ana.id));
    expect(u!.baseCurrency).toBe("EUR");
  });
});
