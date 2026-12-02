import { convertViaEur } from "@money/core";
import { and, asc, inArray, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { fxRates } from "../db/schema";

/** ECB reference rates (PRD US-014). */
export const FX_URL = "https://api.frankfurter.app/latest?from=EUR";
/** Daily at 16:30 UTC, after the ECB publishes. */
export const FX_SCHEDULE = "30 16 * * *";

/** Fetches today's ECB rates and stores them in fx_rates (replacing that date's rows). */
export async function runFxJob(db: Db, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(FX_URL);
  if (!res.ok) throw new Error(`FX source answered ${res.status}`);
  const body = (await res.json()) as { date: string; rates: Record<string, number> };
  const rows = Object.entries(body.rates).map(([currency, rate]) => ({
    date: body.date,
    currency,
    ratePerEur: String(rate),
  }));
  if (!rows.length) return;
  await db
    .insert(fxRates)
    .values(rows)
    .onConflictDoUpdate({ target: [fxRates.date, fxRates.currency], set: { ratePerEur: sql`excluded.rate_per_eur` } });
}

type RateRow = { date: string; rate: string };

/** Latest rate on or before `date` from rows sorted by date ascending. */
function rateOn(rows: RateRow[] | undefined, date: string): string | undefined {
  if (!rows) return undefined;
  let found: string | undefined;
  for (const r of rows) {
    if (r.date > date) break;
    found = r.rate;
  }
  return found;
}

export function fxService(db: Db) {
  return {
    /**
     * Returns a converter into `base` for amounts dated up to `maxDate`. Each conversion
     * uses the rate of its own date, or the most recent earlier one (weekends, holidays).
     */
    async converter(base: string, currencies: string[], maxDate: string) {
      const needed = [...new Set([...currencies, base])].filter((c) => c !== "EUR");
      const byCurrency = new Map<string, RateRow[]>();
      if (needed.length) {
        const rows = await db
          .select({ currency: fxRates.currency, date: fxRates.date, rate: fxRates.ratePerEur })
          .from(fxRates)
          .where(and(inArray(fxRates.currency, needed), lte(fxRates.date, maxDate)))
          .orderBy(asc(fxRates.date));
        for (const r of rows) {
          const list = byCurrency.get(r.currency) ?? [];
          list.push({ date: r.date, rate: r.rate });
          byCurrency.set(r.currency, list);
        }
      }
      return (amountMinor: number, currency: string, date: string): number | null => {
        if (currency === base) return amountMinor;
        const rates: Record<string, string> = {};
        for (const c of [currency, base]) {
          const r = c === "EUR" ? "1" : rateOn(byCurrency.get(c), date);
          if (r === undefined) return null;
          rates[c] = r;
        }
        return convertViaEur(amountMinor, currency, base, rates);
      };
    },
  };
}

export type FxService = ReturnType<typeof fxService>;
