import { isKnownCurrency } from "@money/core";
import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { AuthEnv } from "../types";

const MAX_NAME = 60;

/** Returns the PRD error message for an invalid account name, or null. */
function nameError(name: unknown): string | null {
  if (typeof name !== "string" || !name.trim()) return "Name is required";
  if (name.trim().length > MAX_NAME) return `Name must be at most ${MAX_NAME} characters`;
  return null;
}

export function accountRoutes(repo: AccountsRepo) {
  return new Hono<AuthEnv>()
    .get("/accounts", async (c) => c.json({ items: await repo.list(c.var.user.id) }))
    .post("/accounts", async (c) => {
      const body = await readJson(c);
      const err = nameError(body.name);
      if (err) return unprocessable(c, err);
      if (!isKnownCurrency(body.currency)) return unprocessable(c, "Unknown currency");
      const opening = body.openingBalance ?? 0;
      if (!Number.isInteger(opening)) return unprocessable(c, "Opening balance must be a whole number of cents");
      const created = await repo.create(c.var.user.id, {
        name: (body.name as string).trim(),
        currency: body.currency,
        openingBalance: opening as number,
      });
      return c.json(created, 201);
    })
    .get("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      const account = isUuid(id) ? await repo.get(c.var.user.id, id) : null;
      return account ? c.json(account) : notFound(c);
    })
    .patch("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(c.var.user.id, id))) return notFound(c);
      const body = await readJson(c);
      const err = nameError(body.name);
      if (err) return unprocessable(c, err);
      return c.json(await repo.rename(c.var.user.id, id, (body.name as string).trim()));
    })
    .delete("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(c.var.user.id, id))) return notFound(c);
      const n = await repo.transactionCount(c.var.user.id, id);
      if (n > 0) {
        const noun = n === 1 ? "transaction" : "transactions";
        return c.json({ error: `Account has ${n} ${noun}. Delete or move them first.` }, 409);
      }
      await repo.remove(c.var.user.id, id);
      return c.body(null, 204);
    });
}
