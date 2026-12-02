import { and, asc, count, eq, gte, lt, or, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { aiInsights, aiRuns, importDrafts, users } from "../db/schema";
import { AiError, type AiErrorKind, type AiResult, type AiTask } from "../ai/provider";

const DAY_MS = 24 * 3600_000;
const PENDING = "pending";
/** A reservation older than this no longer counts as in flight (its process died). */
const PENDING_COUNT_MS = 30 * 60_000;

/** Daily at 03:30 UTC: expired drafts and AI run logs older than 30 days. */
export const AI_CLEANUP_SCHEDULE = "30 3 * * *";

export function outcomeOf(e: unknown): AiErrorKind {
  return e instanceof AiError ? e.kind : "failed";
}

/** Consent, rate limits and the run log. */
export function aiUsage(db: Db) {
  return {
    async hasConsent(userId: string): Promise<boolean> {
      const [row] = await db.select({ at: users.aiConsentAt }).from(users).where(eq(users.id, userId));
      return Boolean(row?.at);
    },

    async consent(userId: string): Promise<void> {
      await db.update(users).set({ aiConsentAt: new Date() }).where(eq(users.id, userId));
    },

    /**
     * Reserves one run of `task` before it starts, so parallel requests can't all pass the
     * limit check. Serialised per user+task with an advisory lock; the reservation is a
     * `pending` ai_runs row that counts toward the daily limit and the in-flight cap until
     * `finish` (or `release`, when the run never started) settles it.
     */
    async reserve(
      userId: string,
      task: AiTask,
      limits: { perDay: number; inFlight: number },
    ): Promise<{ ok: true; runId: string } | { ok: false; retryAfter: number }> {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ai:${userId}:${task}`}))`);
        const since = new Date(Date.now() - DAY_MS);
        const mine = and(eq(aiRuns.userId, userId), eq(aiRuns.task, task));
        const [inFlight] = await tx
          .select({ n: count() })
          .from(aiRuns)
          .where(and(mine, eq(aiRuns.outcome, PENDING), gte(aiRuns.createdAt, new Date(Date.now() - PENDING_COUNT_MS))));
        if ((inFlight?.n ?? 0) >= limits.inFlight) return { ok: false as const, retryAfter: 60 };
        const where = and(mine, gte(aiRuns.createdAt, since));
        const [n] = await tx.select({ n: count() }).from(aiRuns).where(where);
        if ((n?.n ?? 0) >= limits.perDay) {
          const [oldest] = await tx.select({ at: aiRuns.createdAt }).from(aiRuns).where(where).orderBy(asc(aiRuns.createdAt)).limit(1);
          const retryAfter = oldest ? Math.max(1, Math.ceil((oldest.at.getTime() + DAY_MS - Date.now()) / 1000)) : 60;
          return { ok: false as const, retryAfter };
        }
        const [row] = await tx.insert(aiRuns).values({ userId, task, outcome: PENDING, durationMs: 0 }).returning({ id: aiRuns.id });
        return { ok: true as const, runId: row!.id };
      });
    },

    /** Settles a reservation with the run's outcome. */
    async finish(runId: string, outcome: "ok" | AiErrorKind, meta: Partial<AiResult["meta"]> & { durationMs: number }) {
      await db
        .update(aiRuns)
        .set({ outcome, durationMs: Math.round(meta.durationMs), account: meta.account ?? null })
        .where(eq(aiRuns.id, runId));
    },

    /** Drops a reservation whose run never started (queue full). */
    async release(runId: string) {
      await db.delete(aiRuns).where(eq(aiRuns.id, runId));
    },
  };
}

export type AiUsage = ReturnType<typeof aiUsage>;

/** On boot: jobs that were running when the process stopped will never finish. */
export async function recoverAiJobs(db: Db): Promise<void> {
  await db
    .update(importDrafts)
    .set({ status: "failed", errorCode: "AI_FAILED", error: "Interrupted. Upload the file again.", updatedAt: new Date() })
    .where(eq(importDrafts.status, "processing"));
  await db
    .update(aiInsights)
    .set({ status: "failed", errorCode: "AI_FAILED", updatedAt: new Date() })
    .where(eq(aiInsights.status, "pending"));
  await db.update(aiRuns).set({ outcome: "failed" }).where(eq(aiRuns.outcome, PENDING));
}

/**
 * Deletes expired drafts (committed ones are kept 90 days for the "imported this file
 * before" warning) and AI run logs older than 30 days.
 */
export async function runAiCleanup(db: Db): Promise<void> {
  const now = new Date();
  await db
    .delete(importDrafts)
    .where(
      or(
        and(lt(importDrafts.expiresAt, now), sql`${importDrafts.status} <> 'committed'`),
        lt(importDrafts.createdAt, new Date(now.getTime() - 90 * DAY_MS)),
      ),
    );
  await db.delete(aiRuns).where(lt(aiRuns.createdAt, new Date(now.getTime() - 30 * DAY_MS)));
}
