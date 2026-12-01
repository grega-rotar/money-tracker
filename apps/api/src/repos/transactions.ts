import { and, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import type { Db } from "../db/client";
import { accounts, categories, transactions } from "../db/schema";

export interface TransactionJson {
  id: string;
  accountId: string;
  accountName: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  categorySource: string | null;
  source: string;
  isTransfer: boolean;
  transferPairId: string | null;
  note: string | null;
}

export interface TransactionFilters {
  /** "YYYY-MM" */
  month?: string;
}

export interface NewTransaction {
  accountId: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  categoryId: string | null;
  categorySource: string | null;
  source: "manual" | "csv" | "bank";
  note?: string | null;
  isTransfer?: boolean;
  dedupeKey?: string | null;
  externalId?: string | null;
}

export type TransactionPatch = Partial<{
  date: string;
  amount: number;
  description: string;
  categoryId: string | null;
  categorySource: string | null;
  note: string | null;
}>;

const columns = {
  id: transactions.id,
  accountId: transactions.accountId,
  accountName: accounts.name,
  date: transactions.date,
  amount: transactions.amountMinor,
  currency: transactions.currency,
  description: transactions.description,
  categoryId: transactions.categoryId,
  categoryName: categories.name,
  categorySource: transactions.categorySource,
  source: transactions.source,
  isTransfer: sql<boolean>`${transactions.isTransfer} = 1`,
  transferPairId: transactions.transferPairId,
  note: transactions.note,
};

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y! + 1}-01` : `${y}-${String(m! + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, to: `${next}-01` };
}

/** Transactions of one user. Every function takes the userId first. */
export function transactionsRepo(db: Db) {
  const base = () =>
    db
      .select(columns)
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(categories, eq(categories.id, transactions.categoryId));

  return {
    async list(userId: string, f: TransactionFilters = {}): Promise<TransactionJson[]> {
      const where: SQL[] = [eq(transactions.userId, userId)];
      if (f.month) {
        const { from, to } = monthRange(f.month);
        where.push(gte(transactions.date, from), lt(transactions.date, to));
      }
      return base()
        .where(and(...where))
        .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id));
    },

    async get(userId: string, id: string): Promise<TransactionJson | null> {
      const [row] = await base().where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
      return row ?? null;
    },

    async create(userId: string, t: NewTransaction): Promise<TransactionJson> {
      const [row] = await db
        .insert(transactions)
        .values({
          userId,
          accountId: t.accountId,
          date: t.date,
          amountMinor: t.amount,
          currency: t.currency,
          description: t.description,
          categoryId: t.categoryId,
          categorySource: t.categorySource,
          source: t.source,
          note: t.note ?? null,
          isTransfer: t.isTransfer ? 1 : 0,
          dedupeKey: t.dedupeKey ?? null,
          externalId: t.externalId ?? null,
        })
        .returning({ id: transactions.id });
      return (await this.get(userId, row!.id))!;
    },

    async update(userId: string, id: string, patch: TransactionPatch): Promise<TransactionJson | null> {
      const set: Partial<typeof transactions.$inferInsert> = {};
      if (patch.date !== undefined) set.date = patch.date;
      if (patch.amount !== undefined) set.amountMinor = patch.amount;
      if (patch.description !== undefined) set.description = patch.description;
      if (patch.categoryId !== undefined) set.categoryId = patch.categoryId;
      if (patch.categorySource !== undefined) set.categorySource = patch.categorySource;
      if (patch.note !== undefined) set.note = patch.note;
      if (Object.keys(set).length) {
        await db.update(transactions).set(set).where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
      }
      return this.get(userId, id);
    },

    async remove(userId: string, id: string): Promise<boolean> {
      const deleted = await db
        .delete(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.id, id)))
        .returning({ id: transactions.id });
      return deleted.length > 0;
    },
  };
}

export type TransactionsRepo = ReturnType<typeof transactionsRepo>;
