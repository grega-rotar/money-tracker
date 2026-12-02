import { sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { budgets } from "../db/schema";
import type { SummaryService } from "./summary";

export type BudgetStatus = "ok" | "warning" | "over";

/** ok below 85 %, warning from 85 % to 100 % inclusive, over above 100 % (exact ratio). */
export function budgetStatus(spent: number, budget: number): BudgetStatus {
  if (spent > budget) return "over";
  if (spent * 100 >= budget * 85) return "warning";
  return "ok";
}

export interface BudgetLine {
  categoryId: string;
  name: string;
  color: string;
  fromMonth: string;
  budget: number;
  spent: number;
  remaining: number;
  percent: number;
  status: BudgetStatus;
}

export function budgetsService(db: Db, summary: SummaryService) {
  return {
    /** Each category's budget in force for `month` (the latest from_month ≤ month) and its spending. */
    async forMonth(userId: string, base: string, month: string): Promise<BudgetLine[]> {
      const rows = await db.execute<{ category_id: string; name: string; color: string; amount_minor: number; from_month: string }>(sql`
        select distinct on (b.category_id) b.category_id, c.name, c.color, b.amount_minor, b.from_month
        from budgets b join categories c on c.id = b.category_id
        where b.user_id = ${userId} and b.from_month <= ${month}
        order by b.category_id, b.from_month desc`);
      if (!rows.rows.length) return [];

      // Outflows only: transfers are excluded upstream, income never reduces spending.
      const spentBy = new Map<string, number>();
      for (const r of await summary.convertedRows(userId, base, month, month)) {
        if (r.amount < 0 && r.categoryId) spentBy.set(r.categoryId, (spentBy.get(r.categoryId) ?? 0) - r.amount);
      }

      return rows.rows
        .map((r) => {
          const budget = Number(r.amount_minor);
          const spent = spentBy.get(r.category_id) ?? 0;
          return {
            categoryId: r.category_id,
            name: r.name,
            color: r.color,
            fromMonth: r.from_month,
            budget,
            spent,
            remaining: budget - spent,
            percent: Math.round((spent / budget) * 100),
            status: budgetStatus(spent, budget),
          };
        })
        .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
    },

    /** Sets the budget from `fromMonth` on (replacing a budget set for that same month). */
    async set(userId: string, categoryId: string, amount: number, fromMonth: string) {
      await db
        .insert(budgets)
        .values({ userId, categoryId, amountMinor: amount, fromMonth })
        .onConflictDoUpdate({
          target: [budgets.userId, budgets.categoryId, budgets.fromMonth],
          set: { amountMinor: amount },
        });
    },
  };
}

export type BudgetsService = ReturnType<typeof budgetsService>;
