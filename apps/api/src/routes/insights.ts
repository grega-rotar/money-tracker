import { ASK_QUESTION_MAX, isValidMonth, monthOf, textLength, type InsightPayload } from "@money/core";
import { and, eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { AI_ERROR_COPY, AiError, errorCodeOf } from "../ai/provider";
import type { Db } from "../db/client";
import { aiInsights } from "../db/schema";
import { readJson, unprocessable } from "../http";
import type { CategoriesRepo } from "../repos/categories";
import { aiUsage, outcomeOf } from "../services/ai-usage";
import { payloadHash, type InsightPayloadService } from "../services/insights";
import type { AuthEnv } from "../types";
import { aiFailure, guardAi, rateLimited, type AiRuntime } from "./ai";

/**
 * A pending row older than this, with no run in flight in this process, is treated as
 * failed. Above the worst case of a queued run (queue wait + 2 x 150 s timeout + grace).
 */
const PENDING_STALE_MS = 15 * 60_000;
/** Ask runs one user may have in flight at once. */
const ASK_IN_FLIGHT = 2;
/** After a failure, GET doesn't retry on its own for this long. */
const FAILED_COOLDOWN_MS = 10 * 60_000;
const ASK_COPY = "Ask a question in a few words (up to 300 characters)";

export interface InsightRouteDeps {
  db: Db;
  ai: AiRuntime | null;
  payloads: InsightPayloadService;
  categories: CategoriesRepo;
}

/** Month from the query or body: default this month; invalid or future → an error message. */
function parseMonth(value: unknown): { month: string } | { error: string } {
  const current = monthOf();
  if (value === undefined || value === null || value === "") return { month: current };
  if (!isValidMonth(value) || value > current) return { error: "Enter a valid month" };
  return { month: value };
}

export function insightRoutes(deps: InsightRouteDeps) {
  const { db, ai } = deps;
  const usage = aiUsage(db);
  const rowFor = (userId: string, month: string) => and(eq(aiInsights.userId, userId), eq(aiInsights.month, month));

  /** user:month pairs with an insights run in flight in this process (never two at once). */
  const inFlight = new Set<string>();
  const key = (userId: string, month: string) => `${userId}:${month}`;

  type Enqueued = { ok: true } | { ok: false; busy: true } | { ok: false; retryAfter: number };

  /**
   * Reserves a run against the daily insights limit, marks the month pending and starts a
   * background run. Refuses when the limit is reached or the queue is full.
   */
  async function enqueue(rt: AiRuntime, userId: string, payload: InsightPayload): Promise<Enqueued> {
    if (inFlight.has(key(userId, payload.month))) return { ok: true };
    const reserved = await usage.reserve(userId, "insights", { perDay: rt.config.limits.refreshesPerDay, inFlight: Infinity });
    if (!reserved.ok) return { ok: false, retryAfter: reserved.retryAfter };
    if (!rt.queue.canAccept()) {
      await usage.release(reserved.runId);
      return { ok: false, busy: true };
    }
    const k = key(userId, payload.month);
    if (inFlight.has(k)) {
      await usage.release(reserved.runId);
      return { ok: true };
    }
    inFlight.add(k);
    const inputHash = payloadHash(payload);
    const now = new Date();
    try {
      await db
        .insert(aiInsights)
        .values({ userId, month: payload.month, status: "pending", inputHash })
        .onConflictDoUpdate({
          target: [aiInsights.userId, aiInsights.month],
          set: { status: "pending", errorCode: null, updatedAt: now },
        });
    } catch (e) {
      inFlight.delete(k);
      await usage.release(reserved.runId).catch(() => undefined);
      throw e;
    }
    void runInsights(rt, userId, payload, inputHash, reserved.runId).finally(() => inFlight.delete(k));
    return { ok: true };
  }

  async function runInsights(rt: AiRuntime, userId: string, payload: InsightPayload, inputHash: string, runId: string) {
    const started = Date.now();
    const where = and(rowFor(userId, payload.month), eq(aiInsights.status, "pending"));
    try {
      const out = await rt.queue.run(() => rt.analyst.insights(payload));
      await usage.finish(runId, "ok", out.meta);
      await db
        .update(aiInsights)
        .set({
          status: "ready",
          content: out.value,
          inputHash,
          model: rt.config.insightsModel,
          errorCode: null,
          generatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(where);
    } catch (e) {
      if (!(e instanceof AiError)) console.error("Insights job failed", { error: String(e) });
      await usage.finish(runId, outcomeOf(e), { durationMs: Date.now() - started }).catch(() => undefined);
      await db
        .update(aiInsights)
        .set({ status: "failed", errorCode: errorCodeOf(e), updatedAt: new Date() })
        .where(where)
        .catch(() => undefined);
    }
  }

  const failedBody = (code: string | null) => {
    const errorCode = (code ?? "AI_FAILED") as keyof typeof AI_ERROR_COPY;
    return { status: "failed" as const, error: AI_ERROR_COPY[errorCode] ?? AI_ERROR_COPY.AI_FAILED, errorCode };
  };

  async function guard(c: Context<AuthEnv>, monthValue: unknown) {
    const g = await guardAi(c, ai, usage);
    if ("response" in g) return g;
    const m = parseMonth(monthValue);
    if ("error" in m) return { response: unprocessable(c, m.error) };
    return { ai: g.ai, month: m.month };
  }

  return new Hono<AuthEnv>()
    .get("/insights", async (c) => {
      const g = await guard(c, c.req.query("month"));
      if ("response" in g) return g.response;
      const user = c.var.user;
      const payload = await deps.payloads.build(user.id, user.baseCurrency, g.month);
      if (payload.totals.spent === 0) return c.json({ status: "empty", month: g.month });

      const [row] = await db.select().from(aiInsights).where(rowFor(user.id, g.month));
      const age = row ? Date.now() - row.updatedAt.getTime() : Infinity;
      if (row?.status === "ready") {
        return c.json({
          status: "ready",
          month: g.month,
          insights: row.content,
          generatedAt: row.generatedAt,
          stale: row.inputHash !== payloadHash(payload),
        });
      }
      const running = inFlight.has(key(user.id, g.month));
      if (running || (row?.status === "pending" && age < PENDING_STALE_MS)) return c.json({ status: "pending", month: g.month }, 202);
      if (row && age < FAILED_COOLDOWN_MS) return c.json({ ...failedBody(row.status === "failed" ? row.errorCode : "AI_FAILED"), month: g.month });
      // Auto-generation counts against the same daily limit as Refresh.
      const started = await enqueue(g.ai, user.id, payload);
      if (!started.ok) {
        if ("busy" in started) return aiFailure(c, new AiError("busy"));
        return c.json({ ...failedBody(row?.status === "failed" ? row.errorCode : "RATE_LIMITED"), month: g.month });
      }
      return c.json({ status: "pending", month: g.month }, 202);
    })
    .post("/insights/refresh", async (c) => {
      const body = await readJson(c);
      const g = await guard(c, body.month);
      if ("response" in g) return g.response;
      const user = c.var.user;
      const [row] = await db.select().from(aiInsights).where(rowFor(user.id, g.month));
      const running = inFlight.has(key(user.id, g.month));
      if (running || (row?.status === "pending" && Date.now() - row.updatedAt.getTime() < PENDING_STALE_MS)) {
        return c.json({ status: "pending", month: g.month }, 202);
      }
      const payload = await deps.payloads.build(user.id, user.baseCurrency, g.month);
      if (payload.totals.spent === 0) return c.json({ status: "empty", month: g.month });
      const started = await enqueue(g.ai, user.id, payload);
      if (!started.ok) return "busy" in started ? aiFailure(c, new AiError("busy")) : rateLimited(c, started.retryAfter);
      return c.json({ status: "pending", month: g.month }, 202);
    })
    .post("/insights/ask", async (c) => {
      const body = await readJson(c);
      const g = await guard(c, body.month);
      if ("response" in g) return g.response;
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (textLength(question) < 3 || textLength(question) > ASK_QUESTION_MAX) return unprocessable(c, ASK_COPY);
      const user = c.var.user;
      const reserved = await usage.reserve(user.id, "ask", { perDay: g.ai.config.limits.asksPerDay, inFlight: ASK_IN_FLIGHT });
      if (!reserved.ok) return rateLimited(c, reserved.retryAfter);

      if (!g.ai.queue.canAccept()) {
        await usage.release(reserved.runId);
        return aiFailure(c, new AiError("busy"));
      }
      const started = Date.now();
      let out;
      try {
        const payload = await deps.payloads.build(user.id, user.baseCurrency, g.month);
        out = await g.ai.queue.run(() => g.ai.analyst.ask(payload, question));
      } catch (e) {
        await usage.finish(reserved.runId, outcomeOf(e), { durationMs: Date.now() - started });
        return aiFailure(c, e);
      }
      await usage.finish(reserved.runId, "ok", out.meta);
      const byName = new Map((await deps.categories.list(user.id)).map((cat) => [cat.name.toLowerCase(), cat]));
      const categories = out.value.categories.flatMap((name) => {
        const cat = byName.get(name.toLowerCase());
        return cat ? [{ id: cat.id, name: cat.name, color: cat.color }] : [];
      });
      return c.json({ answer: out.value.answer, categories });
    });
}
