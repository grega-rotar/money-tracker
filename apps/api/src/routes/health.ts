import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "../db/client";

export function healthRoutes(db: Db) {
  return new Hono().get("/health", async (c) => {
    try {
      await db.execute(sql`select 1`);
      return c.json({ ok: true, db: "up" }, 200);
    } catch {
      return c.json({ ok: false, db: "down" }, 503);
    }
  });
}
