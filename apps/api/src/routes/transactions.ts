import { isValidIsoDate, isValidMonth } from "@money/core";
import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { TransactionPatch, TransactionsRepo } from "../repos/transactions";
import type { AuthEnv } from "../types";

export function transactionRoutes(repo: TransactionsRepo, accountsRepo: AccountsRepo) {
  return new Hono<AuthEnv>()
    .get("/transactions", async (c) => {
      const month = c.req.query("month");
      if (month !== undefined && !isValidMonth(month)) return unprocessable(c, "Enter a valid month");
      return c.json({ items: await repo.list(c.var.user.id, { month }), nextCursor: null });
    })
    .post("/transactions", async (c) => {
      const userId = c.var.user.id;
      const body = await readJson(c);
      const account = isUuid(body.accountId) ? await accountsRepo.get(userId, body.accountId) : null;
      if (!account) return notFound(c);
      if (!isValidIsoDate(body.date)) return unprocessable(c, "Enter a valid date");
      if (!Number.isInteger(body.amount) || body.amount === 0) return unprocessable(c, "Enter a valid amount");
      if (typeof body.description !== "string" || !body.description.trim()) {
        return unprocessable(c, "Description is required");
      }
      const created = await repo.create(userId, {
        accountId: account.id,
        date: body.date,
        amount: body.amount as number,
        currency: account.currency,
        description: body.description.trim(),
        categoryId: null,
        categorySource: null,
        source: "manual",
      });
      return c.json(created, 201);
    })
    .get("/transactions/:id", async (c) => {
      const id = c.req.param("id");
      const t = isUuid(id) ? await repo.get(c.var.user.id, id) : null;
      return t ? c.json(t) : notFound(c);
    })
    .patch("/transactions/:id", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(userId, id))) return notFound(c);
      const body = await readJson(c);
      const patch: TransactionPatch = {};
      if (typeof body.note === "string" || body.note === null) patch.note = body.note as string | null;
      return c.json(await repo.update(userId, id, patch));
    })
    .delete("/transactions/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.remove(c.var.user.id, id))) return notFound(c);
      return c.body(null, 204);
    });
}
