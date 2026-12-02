import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { RecurringService } from "../services/recurring";
import type { AuthEnv } from "../types";

export function recurringRoutes(service: RecurringService) {
  return new Hono<AuthEnv>()
    .get("/recurring", async (c) => {
      const { id, baseCurrency } = c.var.user;
      await service.refresh(id);
      return c.json(await service.list(id, baseCurrency));
    })
    .patch("/recurring/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id)) return notFound(c);
      const body = await readJson(c);
      if (typeof body.ignored !== "boolean") return unprocessable(c, "ignored must be true or false");
      if (!(await service.setIgnored(c.var.user.id, id, body.ignored))) return notFound(c);
      return c.json({ id, ignored: body.ignored });
    });
}
