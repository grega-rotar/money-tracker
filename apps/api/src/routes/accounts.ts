import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { AuthEnv } from "../types";

export function accountRoutes(repo: AccountsRepo) {
  return new Hono<AuthEnv>()
    .get("/accounts", async (c) => c.json({ items: await repo.list(c.var.user.id) }))
    .get("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      const account = isUuid(id) ? await repo.get(c.var.user.id, id) : null;
      return account ? c.json(account) : notFound(c);
    })
    .patch("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(c.var.user.id, id))) return notFound(c);
      const body = await readJson(c);
      if (typeof body.name !== "string" || !body.name.trim()) return unprocessable(c, "Name is required");
      return c.json(await repo.rename(c.var.user.id, id, body.name.trim()));
    })
    .delete("/accounts/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(c.var.user.id, id))) return notFound(c);
      const n = await repo.transactionCount(c.var.user.id, id);
      if (n > 0) return c.json({ error: "Account has transactions" }, 409);
      await repo.remove(c.var.user.id, id);
      return c.body(null, 204);
    });
}
