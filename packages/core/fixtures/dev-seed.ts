/**
 * The dev seed from PRD §12. `npm run seed:dev` inserts it into the local database and
 * the API tests import the same module, so every number in the PRD has one source.
 * Amounts are minor units.
 */

export const SEED_PASSWORD = "correct-horse-9";
export const SEED_MONTH = "2026-11";

export interface SeedAccount {
  name: string;
  currency: string;
  openingBalance: number;
}

export interface SeedTransaction {
  date: string;
  account: string;
  description: string;
  amount: number;
  /** Category name, or null for uncategorised. */
  category: string | null;
  /** Rows with the same transfer key are the two legs of one transfer. */
  transfer?: string;
}

export interface SeedBudget {
  category: string;
  amount: number;
  fromMonth: string;
}

export interface SeedUser {
  key: "ana" | "bor" | "unverified";
  email: string;
  name: string;
  emailVerified: boolean;
  baseCurrency: string;
  accounts: SeedAccount[];
  transactions: SeedTransaction[];
  budgets: SeedBudget[];
}

const ana: SeedUser = {
  key: "ana",
  email: "ana@example.test",
  name: "Ana",
  emailVerified: true,
  baseCurrency: "EUR",
  accounts: [
    { name: "Revolut EUR", currency: "EUR", openingBalance: 100000 },
    { name: "Revolut USD", currency: "USD", openingBalance: 0 },
    { name: "Cash", currency: "EUR", openingBalance: 10000 },
  ],
  transactions: [
    // November 2026: 20 transactions.
    { date: "2026-11-01", account: "Revolut EUR", description: "ACME d.o.o. salary", amount: 250000, category: "Income" },
    { date: "2026-11-02", account: "Revolut EUR", description: "Mercator", amount: -4250, category: "Groceries" },
    { date: "2026-11-03", account: "Revolut EUR", description: "Netflix", amount: -1399, category: "Subscriptions" },
    { date: "2026-11-04", account: "Revolut EUR", description: "OMV", amount: -6000, category: "Transport" },
    { date: "2026-11-05", account: "Revolut EUR", description: "Mercator", amount: -3780, category: "Groceries" },
    { date: "2026-11-06", account: "Revolut EUR", description: "Restavracija Pri Lojzetu", amount: -4800, category: "Eating out" },
    { date: "2026-11-07", account: "Revolut EUR", description: "Spotify", amount: -1099, category: "Subscriptions" },
    { date: "2026-11-08", account: "Revolut EUR", description: "Exchanged to USD", amount: -20000, category: null, transfer: "eur-usd" },
    { date: "2026-11-08", account: "Revolut USD", description: "Exchanged from EUR", amount: 23000, category: null, transfer: "eur-usd" },
    { date: "2026-11-09", account: "Revolut EUR", description: "Spar", amount: -2510, category: "Groceries" },
    { date: "2026-11-10", account: "Revolut EUR", description: "Stanovanje d.o.o. rent", amount: -65000, category: "Housing" },
    { date: "2026-11-12", account: "Revolut EUR", description: "Lidl", amount: -6140, category: "Groceries" },
    { date: "2026-11-14", account: "Revolut EUR", description: "Starbucks", amount: -540, category: "Eating out" },
    { date: "2026-11-15", account: "Revolut USD", description: "Amazon", amount: -12999, category: "Shopping" },
    {
      date: "2026-11-16",
      account: "Revolut EUR",
      description: "Trgovina z zelo dolgim imenom in posebnimi znaki ČŠŽ & Co. — Ljubljana Center",
      amount: -999,
      category: "Shopping",
    },
    { date: "2026-11-18", account: "Revolut EUR", description: "Uber", amount: -1430, category: "Transport" },
    { date: "2026-11-19", account: "Revolut EUR", description: "Mercator", amount: -1820, category: "Groceries" },
    { date: "2026-11-20", account: "Cash", description: "Market stall", amount: -1200, category: null },
    { date: "2026-11-21", account: "Revolut EUR", description: "Bolt Food", amount: -2260, category: "Eating out" },
    { date: "2026-11-26", account: "Revolut EUR", description: "Lidl", amount: -5500, category: "Groceries" },
    // History for recurring detection (not in November).
    { date: "2026-09-03", account: "Revolut EUR", description: "Netflix", amount: -1399, category: "Subscriptions" },
    { date: "2026-10-03", account: "Revolut EUR", description: "Netflix", amount: -1399, category: "Subscriptions" },
    { date: "2026-09-07", account: "Revolut EUR", description: "Spotify", amount: -1099, category: "Subscriptions" },
    { date: "2026-10-07", account: "Revolut EUR", description: "Spotify", amount: -1099, category: "Subscriptions" },
  ],
  budgets: [
    { category: "Groceries", amount: 30000, fromMonth: "2026-11" },
    { category: "Eating out", amount: 6000, fromMonth: "2026-11" },
  ],
};

/** Isolation data. None of it may ever appear for Ana. */
const bor: SeedUser = {
  key: "bor",
  email: "bor@example.test",
  name: "Bor",
  emailVerified: true,
  baseCurrency: "EUR",
  accounts: [{ name: "Revolut EUR", currency: "EUR", openingBalance: 50000 }],
  transactions: [
    { date: "2026-11-01", account: "Revolut EUR", description: "ACME d.o.o. salary", amount: 180000, category: "Income" },
    { date: "2026-11-04", account: "Revolut EUR", description: "Mercator", amount: -9900, category: "Groceries" },
    { date: "2026-11-11", account: "Revolut EUR", description: "Amazon", amount: -1500, category: null },
    { date: "2026-11-17", account: "Revolut EUR", description: "Spar", amount: -2000, category: "Groceries" },
    { date: "2026-11-23", account: "Revolut EUR", description: "OMV", amount: -4500, category: "Transport" },
  ],
  budgets: [],
};

/** Used by the EMAIL_NOT_VERIFIED criteria. No data. */
const unverified: SeedUser = {
  key: "unverified",
  email: "unverified@example.test",
  name: "Unverified",
  emailVerified: false,
  baseCurrency: "EUR",
  accounts: [],
  transactions: [],
  budgets: [],
};

export const DEV_SEED: readonly SeedUser[] = [ana, bor, unverified];

/** Fixed test FX rate: 1 EUR = 1.15 USD for every date. */
export const TEST_FX_RATES: Readonly<Record<string, string>> = { USD: "1.15" };
