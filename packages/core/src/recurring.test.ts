import { describe, expect, it } from "vitest";
import { DEV_SEED } from "../fixtures/dev-seed";
import { detectRecurring, type RecurringInput } from "./recurring";

const ana = DEV_SEED.find((u) => u.key === "ana")!;
const seedRows: RecurringInput[] = ana.transactions
  .filter((t) => !t.transfer)
  .map((t) => ({ date: t.date, amountMinor: t.amount, currency: ana.accounts.find((a) => a.name === t.account)!.currency, description: t.description }));

const tx = (date: string, amountMinor: number, description: string): RecurringInput => ({ date, amountMinor, currency: "EUR", description });

describe("detectRecurring", () => {
  it("finds exactly Netflix and Spotify in the seed, with the next expected dates", () => {
    const series = detectRecurring(seedRows);
    expect(series.map((s) => ({ merchant: s.merchant, amountMinor: s.amountMinor, nextExpected: s.nextExpected }))).toEqual([
      { merchant: "netflix", amountMinor: -1399, nextExpected: "2026-12-03" },
      { merchant: "spotify", amountMinor: -1099, nextExpected: "2026-12-07" },
    ]);
    expect(series[0]).toMatchObject({ name: "Netflix", currency: "EUR", dayOfMonth: 3 });
  });

  it("does not flag Mercator, seen 3 times in November alone", () => {
    expect(detectRecurring(seedRows).some((s) => s.merchant === "mercator")).toBe(false);
  });

  it("does not flag a merchant seen in September and November but not October", () => {
    const rows = [tx("2026-09-10", -999, "Gym"), tx("2026-11-10", -999, "Gym"), tx("2026-12-10", -999, "Gym")];
    expect(detectRecurring(rows)).toEqual([]);
  });

  it("allows ±3 days and ±10% amount, and no more", () => {
    // Days and amounts are compared with the latest occurrence (5th, -10.00).
    const ok = [tx("2026-08-03", -950, "Gym"), tx("2026-09-07", -1090, "Gym"), tx("2026-10-05", -1000, "Gym")];
    expect(detectRecurring(ok).map((s) => s.merchant)).toEqual(["gym"]);
    const dayOff = [tx("2026-08-05", -1000, "Gym"), tx("2026-09-10", -1000, "Gym"), tx("2026-10-05", -1000, "Gym")];
    expect(detectRecurring(dayOff)).toEqual([]);
    const amountOff = [tx("2026-08-05", -1000, "Gym"), tx("2026-09-05", -1200, "Gym"), tx("2026-10-05", -1000, "Gym")];
    expect(detectRecurring(amountOff)).toEqual([]);
  });

  it("ignores income", () => {
    const salary = ["2026-09-01", "2026-10-01", "2026-11-01"].map((d) => tx(d, 250000, "ACME d.o.o. salary"));
    expect(detectRecurring(salary)).toEqual([]);
  });

  it("clamps the next date to the end of a short month", () => {
    const rows = ["2026-10-31", "2026-11-30", "2026-12-31"].map((d) => tx(d, -500, "Cloud"));
    expect(detectRecurring(rows)[0]!.nextExpected).toBe("2027-01-31");
    const jan = ["2026-11-30", "2026-12-31", "2027-01-31"].map((d) => tx(d, -500, "Cloud"));
    expect(detectRecurring(jan)[0]!.nextExpected).toBe("2027-02-28");
  });

  it("handles 5,000 transactions in under 200 ms", () => {
    const merchants = Array.from({ length: 250 }, (_, i) => `Merchant ${String.fromCharCode(65 + (i % 26))}${i}`);
    const rows: RecurringInput[] = [];
    for (let i = 0; i < 5000; i++) {
      const m = i % 20;
      rows.push(tx(`2026-${String((m % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`, -(100 + (i % 900)), merchants[i % 250]!));
    }
    detectRecurring(rows); // warm-up
    const start = performance.now();
    detectRecurring(rows);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
