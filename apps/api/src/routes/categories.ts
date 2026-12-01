import { Hono } from "hono";
import type { CategoriesRepo } from "../repos/categories";
import type { AuthEnv } from "../types";

export function categoryRoutes(repo: CategoriesRepo) {
  return new Hono<AuthEnv>().get("/categories", async (c) => c.json({ items: await repo.list(c.var.user.id) }));
}
