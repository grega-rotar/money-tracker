import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { CategoriesRepo } from "../repos/categories";
import type { AuthEnv } from "../types";

const MAX_NAME = 40;
const COLOR = /^#[0-9a-f]{6}$/i;

type Body = Record<string, unknown>;

function fieldsError(body: Body, requireName: boolean): string | null {
  if (requireName || "name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) return "Name is required";
    if (body.name.trim().length > MAX_NAME) return `Name must be at most ${MAX_NAME} characters`;
  }
  if ("icon" in body && (typeof body.icon !== "string" || !body.icon.trim() || body.icon.length > 40)) return "Enter a valid icon";
  if ("color" in body && (typeof body.color !== "string" || !COLOR.test(body.color))) return "Enter a valid color";
  return null;
}

function fields(body: Body) {
  return {
    ...(typeof body.name === "string" ? { name: body.name.trim() } : {}),
    ...(typeof body.icon === "string" ? { icon: body.icon } : {}),
    ...(typeof body.color === "string" ? { color: body.color } : {}),
  };
}

export function categoryRoutes(repo: CategoriesRepo) {
  return new Hono<AuthEnv>()
    .get("/categories", async (c) => c.json({ items: await repo.list(c.var.user.id) }))
    .post("/categories", async (c) => {
      const userId = c.var.user.id;
      const body = await readJson(c);
      const err = fieldsError(body, true);
      if (err) return unprocessable(c, err);
      if (await repo.nameTaken(userId, (body.name as string).trim())) return c.json({ error: "Category already exists" }, 409);
      return c.json(await repo.create(userId, fields(body) as { name: string }), 201);
    })
    .patch("/categories/:id", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.get(userId, id))) return notFound(c);
      const body = await readJson(c);
      const err = fieldsError(body, false);
      if (err) return unprocessable(c, err);
      if (typeof body.name === "string" && (await repo.nameTaken(userId, body.name.trim(), id))) {
        return c.json({ error: "Category already exists" }, 409);
      }
      return c.json(await repo.update(userId, id, fields(body)));
    })
    .delete("/categories/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id) || !(await repo.remove(c.var.user.id, id))) return notFound(c);
      return c.body(null, 204);
    });
}
