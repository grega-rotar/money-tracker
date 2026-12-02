import { Hono } from "hono";
import { unprocessable } from "../http";
import { isKnownTimeZone, type StreakService } from "../services/streak";
import type { AuthEnv } from "../types";

export function streakRoutes(service: StreakService) {
  return new Hono<AuthEnv>().get("/streak", async (c) => {
    const tz = c.req.query("tz") || "UTC";
    if (!isKnownTimeZone(tz)) return unprocessable(c, "Unknown time zone");
    return c.json(await service.streak(c.var.user.id, tz));
  });
}
