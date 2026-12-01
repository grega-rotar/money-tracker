import { DEV_SEED, SEED_PASSWORD, TEST_FX_RATES, type SeedUser } from "@money/core/fixtures/dev-seed.ts";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Db } from "./client";
import { defaultCategoryRows } from "./default-categories";
import * as s from "./schema";

export interface SeededUser {
  id: string;
  email: string;
  accounts: Record<string, string>;
  categories: Record<string, string>;
  transactions: { id: string; description: string; amount: number; date: string; account: string }[];
}

export type Seeded = Record<SeedUser["key"], SeededUser>;

/**
 * Removes all user data (local development and tests only). Built-in merchant rules
 * (user_id null) come from a migration and stay.
 */
export async function resetDatabase(db: Db): Promise<void> {
  await db.execute(sql`DELETE FROM users`); // cascades to every table with a user_id
  await db.execute(sql`TRUNCATE verifications, rate_limits, fx_rates`);
}

/** Inserts the PRD §12 dev seed. Users can sign in with SEED_PASSWORD. */
export async function seedDatabase(db: Db): Promise<Seeded> {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const out = {} as Seeded;

  // Fixed reference rates (1 EUR = 1.15 USD) from before any seeded transaction, so every
  // date falls back to them. No real FX source is contacted in development or tests.
  await db
    .insert(s.fxRates)
    .values(Object.entries(TEST_FX_RATES).map(([currency, ratePerEur]) => ({ date: "2026-01-01", currency, ratePerEur })))
    .onConflictDoNothing();

  for (const u of DEV_SEED) {
    const userId = randomUUID();
    await db.insert(s.users).values({
      id: userId,
      name: u.name,
      email: u.email,
      emailVerified: u.emailVerified,
      baseCurrency: u.baseCurrency,
    });
    await db.insert(s.authAccounts).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: passwordHash,
    });

    const cats = await db
      .insert(s.categories)
      .values(defaultCategoryRows(userId))
      .returning({ id: s.categories.id, name: s.categories.name });
    const categories = Object.fromEntries(cats.map((c) => [c.name, c.id]));

    const accounts: Record<string, string> = {};
    for (const a of u.accounts) {
      const [row] = await db
        .insert(s.accounts)
        .values({ userId, name: a.name, currency: a.currency, openingBalanceMinor: a.openingBalance })
        .returning({ id: s.accounts.id });
      accounts[a.name] = row!.id;
    }
    const currencyOf = Object.fromEntries(u.accounts.map((a) => [a.name, a.currency]));

    const transactions: SeededUser["transactions"] = [];
    const transferLegs = new Map<string, string[]>();
    for (const t of u.transactions) {
      const [row] = await db
        .insert(s.transactions)
        .values({
          userId,
          accountId: accounts[t.account]!,
          date: t.date,
          amountMinor: t.amount,
          currency: currencyOf[t.account]!,
          description: t.description,
          categoryId: t.category ? categories[t.category]! : null,
          categorySource: t.category ? "user" : null,
          source: "manual",
          isTransfer: t.transfer ? 1 : 0,
        })
        .returning({ id: s.transactions.id });
      transactions.push({ id: row!.id, description: t.description, amount: t.amount, date: t.date, account: t.account });
      if (t.transfer) transferLegs.set(t.transfer, [...(transferLegs.get(t.transfer) ?? []), row!.id]);
    }
    for (const [a, b] of transferLegs.values()) {
      if (!a || !b) continue;
      await db.execute(sql`update transactions set transfer_pair_id = ${b} where id = ${a}`);
      await db.execute(sql`update transactions set transfer_pair_id = ${a} where id = ${b}`);
    }

    for (const b of u.budgets) {
      await db.insert(s.budgets).values({
        userId,
        categoryId: categories[b.category]!,
        amountMinor: b.amount,
        fromMonth: b.fromMonth,
      });
    }

    out[u.key] = { id: userId, email: u.email, accounts, categories, transactions };
  }
  return out;
}
