import { currencyDigits, toMajor } from "@money/core";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "../db/client";
import { accounts, categories, transactions } from "../db/schema";
import type { AuthEnv } from "../types";

export const EXPORT_HEADER = ["date", "account", "description", "amount", "currency", "category", "is_transfer", "source", "note"];

/** RFC 4180: quote fields containing a comma, quote or line break; double inner quotes. */
export function csvField(value: string | number | null): string {
  const s = value === null ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportRoutes(db: Db) {
  return new Hono<AuthEnv>().get("/export.csv", async (c) => {
    const rows = await db
      .select({
        date: transactions.date,
        account: accounts.name,
        description: transactions.description,
        amount: transactions.amountMinor,
        currency: transactions.currency,
        category: categories.name,
        isTransfer: transactions.isTransfer,
        source: transactions.source,
        note: transactions.note,
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(eq(transactions.userId, c.var.user.id))
      .orderBy(asc(transactions.date), asc(transactions.createdAt));
    const lines = [
      EXPORT_HEADER.join(","),
      ...rows.map((r) =>
        [
          r.date,
          r.account,
          r.description,
          toMajor(r.amount, r.currency).toFixed(currencyDigits(r.currency)),
          r.currency,
          r.category,
          r.isTransfer,
          r.source,
          r.note,
        ]
          .map(csvField)
          .join(","),
      ),
    ];
    return c.body(lines.join("\r\n") + "\r\n", 200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="money-tracker-export.csv"',
    });
  });
}
