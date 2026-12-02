import { DEFAULT_CATEGORIES } from "@money/core";
import { DEV_SEED, SEED_MONTH, TEST_FX_RATES } from "@money/core/fixtures/dev-seed";
import type { Category, Transaction } from "../lib/types";

/**
 * Ana's November 2026 from the dev seed (PRD §12), shaped like `GET /api/transactions`:
 * newest first, ids `t-<n>`, category ids `c-<slug>`, USD rows converted at the fixed
 * test rate (1 EUR = 1.15 USD).
 */
const ana = DEV_SEED.find((u) => u.key === "ana")!;

export const categoryId = (name: string) => `c-${name.toLowerCase().replace(/\s+/g, "-")}`;

export const ANA_CATEGORIES: Category[] = DEFAULT_CATEGORIES.map((c) => ({ id: categoryId(c.name), ...c }));

const accountId = (name: string) => `a-${name.toLowerCase().replace(/\s+/g, "-")}`;
const currencyOf = (account: string) => ana.accounts.find((a) => a.name === account)!.currency;

export function anaNovember(): Transaction[] {
  const rows = ana.transactions.filter((t) => t.date.startsWith(SEED_MONTH));
  const out = rows.map((t, i): Transaction => {
    const currency = currencyOf(t.account);
    const rate = currency === ana.baseCurrency ? null : Number(TEST_FX_RATES[currency]);
    const pair = t.transfer ? rows.findIndex((o, j) => j !== i && o.transfer === t.transfer) : -1;
    return {
      id: `t-${i + 1}`,
      accountId: accountId(t.account),
      accountName: t.account,
      date: t.date,
      amount: t.amount,
      currency,
      description: t.description,
      categoryId: t.category ? categoryId(t.category) : null,
      categoryName: t.category,
      categorySource: t.category ? "user" : null,
      source: "manual",
      isTransfer: Boolean(t.transfer),
      transferPairId: pair >= 0 ? `t-${pair + 1}` : null,
      transferAccountName: pair >= 0 ? rows[pair]!.account : null,
      note: null,
      baseAmount: rate ? Math.round(t.amount / rate) : null,
      baseCurrency: ana.baseCurrency,
    };
  });
  // The API lists newest first.
  return out.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}
