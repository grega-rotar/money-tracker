import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { accounts, transactions } from "../db/schema";

export interface AccountJson {
  id: string;
  name: string;
  currency: string;
  openingBalance: number;
  balance: number;
  bankConnectionId: string | null;
}

// Columns are written out with their table: inside the subquery a bare "id" would
// resolve to transactions.id.
const balance = sql<number>`("accounts"."opening_balance_minor" + coalesce(
  (select sum(t.amount_minor) from transactions t where t.account_id = "accounts"."id"), 0))::int`;

const columns = {
  id: accounts.id,
  name: accounts.name,
  currency: accounts.currency,
  openingBalance: accounts.openingBalanceMinor,
  balance,
  bankConnectionId: accounts.bankConnectionId,
};

/** Accounts of one user. Every function takes the userId first. */
export function accountsRepo(db: Db) {
  return {
    async list(userId: string): Promise<AccountJson[]> {
      return db
        .select(columns)
        .from(accounts)
        .where(eq(accounts.userId, userId))
        .orderBy(asc(accounts.createdAt), asc(accounts.name));
    },

    async get(userId: string, id: string): Promise<AccountJson | null> {
      const [row] = await db
        .select(columns)
        .from(accounts)
        .where(and(eq(accounts.userId, userId), eq(accounts.id, id)));
      return row ?? null;
    },

    async create(
      userId: string,
      data: { name: string; currency: string; openingBalance: number },
    ): Promise<AccountJson> {
      const [row] = await db
        .insert(accounts)
        .values({ userId, name: data.name, currency: data.currency, openingBalanceMinor: data.openingBalance })
        .returning({ id: accounts.id });
      return (await this.get(userId, row!.id))!;
    },

    async rename(userId: string, id: string, name: string): Promise<AccountJson | null> {
      const updated = await db
        .update(accounts)
        .set({ name })
        .where(and(eq(accounts.userId, userId), eq(accounts.id, id)))
        .returning({ id: accounts.id });
      return updated.length ? this.get(userId, id) : null;
    },

    async transactionCount(userId: string, id: string): Promise<number> {
      const [row] = await db
        .select({ n: count() })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.accountId, id)));
      return row?.n ?? 0;
    },

    async remove(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(accounts)
        .where(and(eq(accounts.userId, userId), eq(accounts.id, id)))
        .returning({ id: accounts.id });
      return deleted.length > 0;
    },
  };
}

export type AccountsRepo = ReturnType<typeof accountsRepo>;
