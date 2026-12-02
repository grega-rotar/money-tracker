import { and, desc, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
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
  /** The other leg's account, for transfers. */
  transferAccountName: string | null;
  note: string | null;
}

export interface TransactionFilters {
  /** "YYYY-MM" */
  month?: string;
  accountId?: string;
  categoryId?: string;
  /** Free-text search: ignores case and diacritics. */
  q?: string;
  /** Opaque cursor from a previous page. */
  cursor?: string;
  limit?: number;
}

export const PAGE_SIZE = 50;

interface CursorKey {
  date: string;
  createdAt: string;
  id: string;
}

export function encodeCursor(k: CursorKey): string {
  return Buffer.from(JSON.stringify([k.date, k.createdAt, k.id])).toString("base64url");
}

/** Returns null for a cursor that wasn't produced by encodeCursor. */
export function decodeCursor(cursor: string): CursorKey | null {
  try {
    const v = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => typeof x === "string")) return null;
    const [date, createdAt, id] = v as string[];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date!) || Number.isNaN(Date.parse(createdAt!)) || !/^[0-9a-f-]{36}$/i.test(id!)) return null;
    return { date: date!, createdAt: createdAt!, id: id! };
  } catch {
    return null;
  }
}

/** Escapes LIKE wildcards so the search matches them literally. */
function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface NewTransaction {
  accountId: string;
  date: string;
  amount: number;
  currency: string;
  description: string;
  categoryId: string | null;
  categorySource: string | null;
  source: "manual" | "csv" | "bank" | "smart";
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
  transferAccountName: sql<string | null>`(select a2.name from transactions t2 join accounts a2 on a2.id = t2.account_id
    where t2.id = "transactions"."transfer_pair_id")`,
  note: transactions.note,
};

export class InvalidCursorError extends Error {}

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
    /** One page, newest first. Filters combine with AND. Throws on a malformed cursor. */
    async list(userId: string, f: TransactionFilters = {}): Promise<{ items: TransactionJson[]; nextCursor: string | null }> {
      const where: SQL[] = [eq(transactions.userId, userId)];
      if (f.month) {
        const { from, to } = monthRange(f.month);
        where.push(gte(transactions.date, from), lt(transactions.date, to));
      }
      if (f.accountId) where.push(eq(transactions.accountId, f.accountId));
      if (f.categoryId) where.push(eq(transactions.categoryId, f.categoryId));
      if (f.q?.trim()) {
        where.push(sql`"transactions"."search_text" like '%' || lower(unaccent(${likeEscape(f.q.trim())})) || '%'`);
      }
      if (f.cursor) {
        const k = decodeCursor(f.cursor);
        if (!k) throw new InvalidCursorError();
        where.push(sql`("transactions"."date", "transactions"."created_at", "transactions"."id")
          < (${k.date}::date, ${k.createdAt}::timestamptz, ${k.id}::uuid)`);
      }
      const limit = f.limit ?? PAGE_SIZE;
      const rows = await db
        .select({ ...columns, cursorCreatedAt: sql<string>`"transactions"."created_at"::text` })
        .from(transactions)
        .innerJoin(accounts, eq(accounts.id, transactions.accountId))
        .leftJoin(categories, eq(categories.id, transactions.categoryId))
        .where(and(...where))
        .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
        .limit(limit + 1);
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      const nextCursor =
        rows.length > limit && last ? encodeCursor({ date: last.date, createdAt: last.cursorCreatedAt, id: last.id }) : null;
      return { items: page.map(({ cursorCreatedAt: _c, ...t }) => t), nextCursor };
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
      return db.transaction(async (tx) => {
        const deleted = await tx
          .delete(transactions)
          .where(and(eq(transactions.userId, userId), eq(transactions.id, id)))
          .returning({ id: transactions.id, pair: transactions.transferPairId });
        const pair = deleted[0]?.pair;
        if (pair) {
          // The other leg is no longer a transfer.
          await tx
            .update(transactions)
            .set({ isTransfer: 0, transferPairId: null })
            .where(and(eq(transactions.userId, userId), eq(transactions.id, pair)));
        }
        return deleted.length > 0;
      });
    },

    /**
     * Inserts imported rows, skipping any whose (account, dedupe key) already exists.
     * Returns how many were inserted.
     */
    async insertDeduped(userId: string, rows: (NewTransaction & { dedupeKey: string })[]): Promise<number> {
      if (!rows.length) return 0;
      const inserted = await db
        .insert(transactions)
        .values(
          rows.map((t) => ({
            userId,
            accountId: t.accountId,
            date: t.date,
            amountMinor: t.amount,
            currency: t.currency,
            description: t.description,
            categoryId: t.categoryId,
            categorySource: t.categorySource,
            source: t.source,
            isTransfer: t.isTransfer ? 1 : 0,
            dedupeKey: t.dedupeKey,
            externalId: t.externalId ?? null,
          })),
        )
        .onConflictDoNothing({ target: [transactions.accountId, transactions.dedupeKey] })
        .returning({ id: transactions.id });
      return inserted.length;
    },

    /** Links two of the user's transactions as the legs of one transfer. */
    async linkTransfer(userId: string, aId: string, bId: string): Promise<void> {
      await db.transaction(async (tx) => {
        await tx
          .update(transactions)
          .set({ isTransfer: 1, transferPairId: bId })
          .where(and(eq(transactions.userId, userId), eq(transactions.id, aId)));
        await tx
          .update(transactions)
          .set({ isTransfer: 1, transferPairId: aId })
          .where(and(eq(transactions.userId, userId), eq(transactions.id, bId)));
      });
    },

    /**
     * Distinct local dates ("YYYY-MM-DD" in `timeZone`) on which the user logged a transaction by
     * hand or by import (bank sync excluded), within the 400 days up to `now`. The zone is a bound
     * parameter; callers validate it first.
     */
    async loggedDates(userId: string, timeZone: string, now: Date): Promise<string[]> {
      const at = now.toISOString();
      const rows = await db
        .selectDistinct({ day: sql<string>`to_char((${transactions.createdAt} at time zone ${timeZone})::date, 'YYYY-MM-DD')` })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            inArray(transactions.source, ["manual", "csv", "smart"]),
            sql`${transactions.createdAt} <= ${at}::timestamptz`,
            sql`${transactions.createdAt} > ${at}::timestamptz - interval '400 days'`,
          ),
        );
      return rows.map((r) => r.day);
    },
  };
}

export type TransactionsRepo = ReturnType<typeof transactionsRepo>;
