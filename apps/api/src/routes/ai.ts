import type { Context } from "hono";
import { Hono } from "hono";
import { aiAnalyst, type AiAnalyst } from "../ai/analyst";
import { aiExtractor, type AiExtractor } from "../ai/extractor";
import { AI_ERROR_COPY, AI_ERROR_STATUS, errorCodeOf, type AiConfig, type AiProvider } from "../ai/provider";
import { createAiQueue, type AiQueue } from "../ai/queue";
import type { Db } from "../db/client";
import { aiUsage, type AiUsage } from "../services/ai-usage";
import type { AuthEnv } from "../types";

export interface AiDeps {
  provider: AiProvider;
  config: AiConfig;
}

/** Everything the AI routes share in one API process. */
export interface AiRuntime {
  config: AiConfig;
  provider: AiProvider;
  queue: AiQueue;
  extractor: AiExtractor;
  analyst: AiAnalyst;
}

export function createAiRuntime(deps: AiDeps | undefined): AiRuntime | null {
  if (!deps) return null;
  return {
    config: deps.config,
    provider: deps.provider,
    queue: createAiQueue(deps.config.concurrency),
    extractor: aiExtractor(deps.provider, deps.config),
    analyst: aiAnalyst(deps.provider, deps.config),
  };
}

export function aiUnavailable(c: Context) {
  return c.json({ error: AI_ERROR_COPY.AI_UNAVAILABLE, code: "AI_UNAVAILABLE" }, 503);
}

export function consentRequired(c: Context) {
  return c.json({ error: AI_ERROR_COPY.AI_CONSENT_REQUIRED, code: "AI_CONSENT_REQUIRED" }, 403);
}

export function rateLimited(c: Context, retryAfter: number) {
  c.header("Retry-After", String(retryAfter));
  return c.json({ error: AI_ERROR_COPY.RATE_LIMITED, code: "RATE_LIMITED" }, 429);
}

/** Maps an AI failure to its HTTP status, code and user copy (never the model's text). */
export function aiFailure(c: Context, e: unknown) {
  const code = errorCodeOf(e);
  return c.json({ error: AI_ERROR_COPY[code], code }, AI_ERROR_STATUS[code]);
}

/**
 * The checks every AI route starts with: AI configured (else 503), consent given (else
 * 403). Returns the runtime, or the response to send.
 */
export async function guardAi(
  c: Context<AuthEnv>,
  ai: AiRuntime | null,
  usage: AiUsage,
): Promise<{ ai: AiRuntime } | { response: Response }> {
  if (!ai) return { response: aiUnavailable(c) };
  if (!(await usage.hasConsent(c.var.user.id))) return { response: consentRequired(c) };
  return { ai };
}

export function aiRoutes(db: Db, ai: AiRuntime | null) {
  const usage = aiUsage(db);
  return new Hono<AuthEnv>()
    .get("/ai/status", async (c) => {
      const limits = ai?.config.limits ?? { importsPerDay: 0, asksPerDay: 0, refreshesPerDay: 0 };
      return c.json({ enabled: ai !== null, consented: await usage.hasConsent(c.var.user.id), limits });
    })
    .post("/ai/consent", async (c) => {
      if (!ai) return aiUnavailable(c);
      await usage.consent(c.var.user.id);
      return c.json({ consented: true });
    });
}
