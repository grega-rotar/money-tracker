import { addMonths } from "./dates";
import { normaliseMerchant } from "./categorise";

export interface RecurringInput {
  date: string;
  amountMinor: number;
  currency: string;
  description: string;
}

export interface RecurringSeries {
  /** Normalised merchant, the series key. */
  merchant: string;
  /** Description of the latest occurrence, for display. */
  name: string;
  /** Latest amount (negative: an outflow). */
  amountMinor: number;
  currency: string;
  dayOfMonth: number;
  lastDate: string;
  nextExpected: string;
}

const MIN_MONTHS = 3;
const DAY_TOLERANCE = 3;
const AMOUNT_TOLERANCE = 0.1;

function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

/** `day` in `month`, clamped to the month's length ("2027-02", 31 → "2027-02-28"). */
function onDay(month: string, day: number): string {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
}

/**
 * Flags recurring payments: the same normalised merchant (and currency) in 3 or more
 * consecutive months up to its latest occurrence, each within ±3 days of the latest
 * day-of-month and ±10 % of the latest amount. Outflows only.
 */
export function detectRecurring(rows: readonly RecurringInput[]): RecurringSeries[] {
  const groups = new Map<string, RecurringInput[]>();
  for (const r of rows) {
    if (r.amountMinor >= 0) continue;
    const key = `${normaliseMerchant(r.description)}\u0000${r.currency}`;
    const g = groups.get(key);
    if (g) g.push(r);
    else groups.set(key, [r]);
  }

  const out: RecurringSeries[] = [];
  for (const [key, list] of groups) {
    if (list.length < MIN_MONTHS) continue;
    let latest = list[0]!;
    for (const r of list) if (r.date > latest.date) latest = r;
    const refDay = Number(latest.date.slice(8, 10));
    const refAmount = Math.abs(latest.amountMinor);
    const byMonth = new Map<string, RecurringInput[]>();
    for (const r of list) {
      const m = r.date.slice(0, 7);
      byMonth.set(m, [...(byMonth.get(m) ?? []), r]);
    }
    const fits = (r: RecurringInput, month: string) =>
      Math.abs(Number(r.date.slice(8, 10)) - Math.min(refDay, daysInMonth(month))) <= DAY_TOLERANCE &&
      Math.abs(Math.abs(r.amountMinor) - refAmount) <= refAmount * AMOUNT_TOLERANCE;

    let month = latest.date.slice(0, 7);
    let run = 0;
    while ((byMonth.get(month) ?? []).some((r) => fits(r, month))) {
      run++;
      month = addMonths(month, -1);
    }
    if (run < MIN_MONTHS) continue;

    out.push({
      merchant: key.split("\u0000")[0]!,
      name: latest.description,
      amountMinor: latest.amountMinor,
      currency: latest.currency,
      dayOfMonth: refDay,
      lastDate: latest.date,
      nextExpected: onDay(addMonths(latest.date.slice(0, 7), 1), refDay),
    });
  }
  return out.sort((a, b) => a.merchant.localeCompare(b.merchant));
}
