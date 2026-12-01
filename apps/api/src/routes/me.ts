import { Hono } from "hono";
import type { AuthEnv } from "../types";

export function meRoutes() {
  return new Hono<AuthEnv>().get("/me", (c) => {
    const { email, baseCurrency } = c.var.user;
    return c.json({ email, baseCurrency });
  });
}
