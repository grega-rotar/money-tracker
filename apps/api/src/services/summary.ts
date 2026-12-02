import { addMonths } from "@money/core";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories, transactions } from "../db/schema";
import { monthRange } from "../repos/transactions";
import type { FxService } from "./fx";

export const UNCATEGORISED = "Uncategorised";

export interface CategoryTotal {
  categoryId: string | null;
  name: string;
  color: string | null;
  amount: number;
}

export interface Summary {
  month: string;
  currency: string;
  income: number;
  spent: number;
  net: number;
  byCategory: CategoryTotal[];
  trend: { month: string; income: number; spent: number }[];
  /** False only for a user with no transactions at all. */
  hasTransactions: boolean;
}

interface ConvertedRow {
  month: string;
  date: string;
  description: string;
  amount: number;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
}

/**
 * Money totals in the user's base currency. Transfers never count. Each transaction is
 * converted at its own date's rate, then summed.
 */
export function summaryService(db: Db, fx: FxService) {
  /** Non-transfer transactions in [fromMonth, toMonth], converted to `base`. */
  async function convertedRows(userId: string, base: string, fromMonth: string, toMonth: string): Promise<ConvertedRow[]> {
    const from = monthRange(fromMonth).from;
    const to = monthRange(toMonth).to;
    const rows = await db
      .select({
        date: transactions.date,
        description: transactions.description,
        amount: transactions.amountMinor,
        currency: transactions.currency,
        categoryId: transactions.categoryId,
        categoryName: categories.name,
        categoryColor: categories.color,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.isTransfer, 0),
          gte(transactions.date, from),
          lt(transactions.date, to),
        ),
      );
    if (!rows.length) return [];
    const maxDate = rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0]!.date);
    const toBase = await fx.converter(base, [...new Set(rows.map((r) => r.currency))], maxDate);
    return rows.flatMap((r) => {
      const amount = toBase(r.amount, r.currency, r.date);
      return amount === null
        ? []
        : [{ month: r.date.slice(0, 7), date: r.date, description: r.description, amount, categoryId: r.categoryId, categoryName: r.categoryName, categoryColor: r.categoryColor }];
    });
  }

  return {
    convertedRows,

    async summary(userId: string, base: string, month: string): Promise<Summary> {
      const first = addMonths(month, -5);
      const rows = await convertedRows(userId, base, first, month);
      const trend = Array.from({ length: 6 }, (_, i) => ({ month: addMonths(first, i), income: 0, spent: 0 }));
      for (const r of rows) {
        const t = trend.find((x) => x.month === r.month)!;
        if (r.amount > 0) t.income += r.amount;
        else t.spent += -r.amount;
      }

      const byCategory = new Map<string, CategoryTotal>();
      for (const r of rows) {
        if (r.month !== month || r.amount >= 0) continue;
        const key = r.categoryId ?? "none";
        const entry = byCategory.get(key) ?? {
          categoryId: r.categoryId,
          name: r.categoryName ?? UNCATEGORISED,
          color: r.categoryColor,
          amount: 0,
        };
        entry.amount += -r.amount;
        byCategory.set(key, entry);
      }

      const current = trend.at(-1)!;
      const [any] = await db
        .select({ one: sql<number>`1` })
        .from(transactions)
        .where(eq(transactions.userId, userId))
        .limit(1);
      return {
        month,
        currency: base,
        income: current.income,
        spent: current.spent,
        net: current.income - current.spent,
        byCategory: [...byCategory.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)),
        trend,
        hasTransactions: Boolean(any),
      };
    },
  };
}

export type SummaryService = ReturnType<typeof summaryService>;
