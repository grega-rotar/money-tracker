import { isValidMonth, monthOf } from "@money/core";
import { Hono } from "hono";
import { isUuid, readJson, unprocessable } from "../http";
import type { CategoriesRepo } from "../repos/categories";
import type { BudgetsService } from "../services/budgets";
import type { AuthEnv } from "../types";

export function budgetRoutes(service: BudgetsService, categoriesRepo: CategoriesRepo) {
  return new Hono<AuthEnv>()
    .get("/budgets", async (c) => {
      const month = c.req.query("month") ?? monthOf();
      if (!isValidMonth(month)) return unprocessable(c, "Enter a valid month");
      const { id, baseCurrency } = c.var.user;
      return c.json({ month, currency: baseCurrency, items: await service.forMonth(id, baseCurrency, month) });
    })
    .put("/budgets", async (c) => {
      const { id: userId, baseCurrency } = c.var.user;
      const body = await readJson(c);
      if (!isUuid(body.categoryId) || !(await categoriesRepo.get(userId, body.categoryId))) {
        return unprocessable(c, "Unknown category");
      }
      if (!Number.isInteger(body.amount) || (body.amount as number) <= 0) return unprocessable(c, "Budget must be greater than 0");
      const fromMonth = body.fromMonth ?? monthOf();
      if (!isValidMonth(fromMonth)) return unprocessable(c, "Enter a valid month");
      await service.set(userId, body.categoryId, body.amount as number, fromMonth);
      // Budgets are kept in the base currency.
      return c.json({ categoryId: body.categoryId, amount: body.amount, fromMonth, currency: baseCurrency });
    });
}
