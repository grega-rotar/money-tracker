import { isValidMonth, monthOf } from "@money/core";
import { Hono } from "hono";
import { unprocessable } from "../http";
import type { SummaryService } from "../services/summary";
import type { AuthEnv } from "../types";

export function summaryRoutes(service: SummaryService) {
  return new Hono<AuthEnv>().get("/summary", async (c) => {
    const month = c.req.query("month") ?? monthOf();
    if (!isValidMonth(month)) return unprocessable(c, "Enter a valid month");
    return c.json(await service.summary(c.var.user.id, c.var.user.baseCurrency, month));
  });
}
