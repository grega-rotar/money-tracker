import { detectRecurring, today } from "@money/core";
import { and, asc, eq, notInArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { recurringSeries, transactions } from "../db/schema";
import type { FxService } from "./fx";

export interface RecurringJson {
  id: string;
  merchant: string;
  name: string;
  /** Positive monthly cost in the series' own currency. */
  amount: number;
  currency: string;
  dayOfMonth: number;
  nextExpected: string;
}

export function recurringService(db: Db, fx: FxService) {
  return {
    /**
     * Re-runs detection for one user. New series are added, current ones updated, and
     * series no longer detected are removed — except ignored ones, which stay so they are
     * never flagged again.
     */
    async refresh(userId: string): Promise<void> {
      const rows = await db
        .select({
          date: transactions.date,
          amountMinor: transactions.amountMinor,
          currency: transactions.currency,
          description: transactions.description,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.isTransfer, 0)));
      const series = detectRecurring(rows);
      await db.transaction(async (tx) => {
        for (const s of series) {
          await tx
            .insert(recurringSeries)
            .values({
              userId,
              merchant: s.merchant,
              displayName: s.name,
              amountMinor: s.amountMinor,
              currency: s.currency,
              dayOfMonth: s.dayOfMonth,
              nextExpected: s.nextExpected,
            })
            .onConflictDoUpdate({
              target: [recurringSeries.userId, recurringSeries.merchant],
              set: {
                displayName: s.name,
                amountMinor: s.amountMinor,
                currency: s.currency,
                dayOfMonth: s.dayOfMonth,
                nextExpected: s.nextExpected,
              },
            });
        }
        const keep = series.map((s) => s.merchant);
        await tx
          .delete(recurringSeries)
          .where(
            and(
              eq(recurringSeries.userId, userId),
              eq(recurringSeries.ignored, false),
              ...(keep.length ? [notInArray(recurringSeries.merchant, keep)] : []),
            ),
          );
      });
    },

    /** Active (not ignored) series and their monthly total in the base currency. */
    async list(userId: string, base: string): Promise<{ items: RecurringJson[]; monthlyTotal: number; currency: string }> {
      const rows = await db
        .select()
        .from(recurringSeries)
        .where(and(eq(recurringSeries.userId, userId), eq(recurringSeries.ignored, false)))
        .orderBy(asc(recurringSeries.merchant));
      const items = rows.map((r) => ({
        id: r.id,
        merchant: r.merchant,
        name: r.displayName,
        amount: Math.abs(r.amountMinor),
        currency: r.currency,
        dayOfMonth: r.dayOfMonth,
        nextExpected: r.nextExpected,
      }));
      const toBase = await fx.converter(base, [...new Set(items.map((i) => i.currency))], today());
      const monthlyTotal = items.reduce((sum, i) => sum + (toBase(i.amount, i.currency, today()) ?? 0), 0);
      return { items, monthlyTotal, currency: base };
    },

    async setIgnored(userId: string, id: string, ignored: boolean): Promise<boolean> {
      const updated = await db
        .update(recurringSeries)
        .set({ ignored })
        .where(and(eq(recurringSeries.userId, userId), eq(recurringSeries.id, id)))
        .returning({ id: recurringSeries.id });
      return updated.length > 0;
    },
  };
}

export type RecurringService = ReturnType<typeof recurringService>;
