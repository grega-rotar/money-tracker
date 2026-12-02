import { createHash } from "node:crypto";
import { addMonths, buildInsightPayload, normaliseMerchant, today, type InsightPayload } from "@money/core";
import type { BudgetsService } from "./budgets";
import type { RecurringService } from "./recurring";
import type { SummaryService } from "./summary";

/**
 * Hash of the payload for staleness. `daysElapsed` is left out so a current month's
 * insights only turn stale when the numbers change, not every day.
 */
export function payloadHash(payload: InsightPayload): string {
  const { daysElapsed: _d, ...rest } = payload;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex");
}

/** Builds the aggregate the model sees: totals per category and merchant, nothing that identifies an account. */
export function insightPayloadService(deps: { summary: SummaryService; budgets: BudgetsService; recurring: RecurringService }) {
  return {
    async build(userId: string, base: string, month: string, now: string = today()): Promise<InsightPayload> {
      const converted = await deps.summary.convertedRows(userId, base, addMonths(month, -5), month);
      const budgets = await deps.budgets.forMonth(userId, base, month);
      const recurring = await deps.recurring.list(userId, base);
      return buildInsightPayload({
        month,
        today: now,
        base,
        rows: converted.map((r) => ({
          date: r.date,
          amountBase: r.amount,
          category: r.categoryName,
          merchant: normaliseMerchant(r.description),
        })),
        budgets: budgets.map((b) => ({ category: b.name, amount: b.budget, status: b.status })),
        recurring: recurring.items.map((r) => ({ name: r.name, amount: r.amount, currency: r.currency, nextExpected: r.nextExpected })),
      });
    },
  };
}

export type InsightPayloadService = ReturnType<typeof insightPayloadService>;
