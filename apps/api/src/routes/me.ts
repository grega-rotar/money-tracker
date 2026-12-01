import { isKnownCurrency } from "@money/core";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "../db/client";
import { users } from "../db/schema";
import { readJson, unprocessable } from "../http";
import type { AuthEnv } from "../types";

export function meRoutes(db: Db) {
  return new Hono<AuthEnv>()
    .get("/me", (c) => {
      const { email, baseCurrency } = c.var.user;
      return c.json({ email, baseCurrency });
    })
    .patch("/me", async (c) => {
      const body = await readJson(c);
      if (!isKnownCurrency(body.baseCurrency)) return unprocessable(c, "Unknown currency");
      await db.update(users).set({ baseCurrency: body.baseCurrency, updatedAt: new Date() }).where(eq(users.id, c.var.user.id));
      return c.json({ email: c.var.user.email, baseCurrency: body.baseCurrency });
    });
}
