import { createHash } from "node:crypto";
import { cleanText, DESCRIPTION_MAX, today, type ValidExtraction } from "@money/core";
import { parseRevolutCsv, RevolutCsvError, selectImportable } from "@money/core/revolut-csv";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { mergeExtractions, pageRanges, pdfPages, pdfText, pdfTextChunks, textChunks } from "../ai/chunks";
import type { AiOutcome, ExtractRequest } from "../ai/extractor";
import { detectFileType, pdfPageCount, type FileType } from "../ai/file-type";
import { AI_ERROR_COPY, AiError, errorCodeOf } from "../ai/provider";
import type { Db } from "../db/client";
import { importDrafts } from "../db/schema";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { CategoriesRepo } from "../repos/categories";
import { aiUsage, outcomeOf } from "../services/ai-usage";
import { CommitError, DRAFT_TTL_MS, type SmartImportService } from "../services/smart-import";
import type { AuthEnv } from "../types";
import { aiFailure, guardAi, rateLimited, type AiRuntime } from "./ai";

const DEFAULT_MAX_FILE_MB = 100;
const MAX_PROCESSING = 2;
/** Parts of one long file read at the same time. */
const PARTS_IN_PARALLEL = 2;
const NOTHING_FOUND = "We couldn't find any transactions in this file.";

export interface SmartImportRouteDeps {
  db: Db;
  ai: AiRuntime | null;
  service: SmartImportService;
  accounts: AccountsRepo;
  categories: CategoriesRepo;
}

const draftColumns = {
  id: importDrafts.id,
  status: importDrafts.status,
  filename: importDrafts.filename,
  fileType: importDrafts.fileType,
  document: importDrafts.document,
  rows: importDrafts.rows,
  skipped: importDrafts.skipped,
  warnings: importDrafts.warnings,
  error: importDrafts.error,
  errorCode: importDrafts.errorCode,
  result: importDrafts.result,
  createdAt: importDrafts.createdAt,
  expiresAt: importDrafts.expiresAt,
};

export function smartImportRoutes(deps: SmartImportRouteDeps) {
  const { db, ai, service } = deps;
  const usage = aiUsage(db);
  const maxMb = ai?.config.maxFileMb ?? DEFAULT_MAX_FILE_MB;
  const maxBytes = maxMb * 1024 * 1024;
  const tooLarge = { error: `File is larger than ${maxMb} MB` };
  const live = (userId: string, id: string) =>
    and(eq(importDrafts.id, id), eq(importDrafts.userId, userId), sql`${importDrafts.expiresAt} > now()`);

  /** Background job: model → validated rows → draft rows. Always writes a terminal status and an ai_runs row. */
  async function runExtraction(job: {
    draftId: string;
    userId: string;
    base: string;
    bytes: Uint8Array;
    text?: string;
    type: FileType;
    sha256: string;
    preferredAccountId: string | null;
    runId: string;
    warnings: string[];
  }) {
    const rt = ai!;
    const started = Date.now();
    const processing = and(eq(importDrafts.id, job.draftId), eq(importDrafts.status, "processing"));
    let recorded = false;
    try {
      const [accounts, categories] = await Promise.all([deps.accounts.list(job.userId), deps.categories.list(job.userId)]);
      const base: ExtractRequest = {
        bytes: job.bytes,
        type: job.type,
        categories: categories.map((c) => c.name),
        accounts: accounts.map((a) => ({ name: a.name, currency: a.currency })),
        base: job.base,
        today: today(),
      };
      // Long files are read in parts and the rows joined. A PDF with a text layer is sent
      // as text (fast, exact); a scanned one is read by the model, page range by page range.
      let requests: ExtractRequest[] = [base];
      const asText = (chunks: { text: string; part: number; parts: number }[], type: FileType) =>
        chunks.map((p) => ({ ...base, type, text: p.text, part: { part: p.part, parts: p.parts } }));
      if (job.text !== undefined) {
        requests = asText(textChunks(job.text, job.type === "csv"), job.type);
      } else if (job.type === "pdf") {
        const text = await pdfText(job.bytes);
        if (text) requests = asText(pdfTextChunks(text), "text");
        else {
          const latin1 = Buffer.from(job.bytes.buffer, job.bytes.byteOffset, job.bytes.byteLength).toString("latin1");
          const pages = (await pdfPages(job.bytes)) ?? (pdfPageCount(latin1) || null);
          if (pages && pages > 1) requests = pageRanges(pages).map((pages) => ({ ...base, pages }));
        }
      }
      const outs: (AiOutcome<ValidExtraction> | null)[] = new Array(requests.length).fill(null);
      let firstError: unknown = null;
      let next = 0;
      const worker = async () => {
        while (next < requests.length) {
          const i = next++;
          try {
            outs[i] = await rt.queue.run(() => rt.extractor.extract(requests[i]!));
          } catch (e) {
            // One long file: a single run fails the job; otherwise keep the parts that worked.
            if (requests.length === 1) throw e;
            firstError ??= e;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARTS_IN_PARALLEL, requests.length) }, worker));
      const done = outs.filter((o): o is AiOutcome<ValidExtraction> => o !== null);
      if (!done.length) throw firstError;
      const failed = requests.length - done.length;
      const merged = mergeExtractions(done.map((o) => o.value));
      if (failed) merged.warnings = [`${failed} of ${requests.length} parts of this file couldn't be read. Some transactions may be missing.`, ...merged.warnings].slice(0, 5);
      const out = {
        value: merged,
        meta: {
          durationMs: Date.now() - started,
          account: done[0]?.meta.account,
          ...(done.some((o) => o.meta.costUsd !== undefined) ? { costUsd: done.reduce((n, o) => n + (o.meta.costUsd ?? 0), 0) } : {}),
        },
      };
      await usage.finish(job.runId, "ok", out.meta);
      recorded = true;
      const rows = await service.buildRows(job.userId, out.value, job.preferredAccountId);
      if (!rows.length) {
        await db
          .update(importDrafts)
          .set({ status: "failed", errorCode: "NOTHING_FOUND", error: NOTHING_FOUND, skipped: out.value.skipped, updatedAt: new Date() })
          .where(processing);
        return;
      }
      const again = await service.sameFileWarning(job.userId, job.sha256);
      await db
        .update(importDrafts)
        .set({
          status: "ready",
          document: out.value.document,
          rows,
          skipped: out.value.skipped,
          warnings: [...(again ? [again] : []), ...job.warnings, ...out.value.warnings],
          updatedAt: new Date(),
        })
        .where(processing);
    } catch (e) {
      const code = errorCodeOf(e);
      if (!recorded) await usage.finish(job.runId, outcomeOf(e), { durationMs: Date.now() - started }).catch(() => undefined);
      if (!(e instanceof AiError)) console.error("Smart import job failed", { draft: job.draftId, error: String(e) });
      await db
        .update(importDrafts)
        .set({ status: "failed", errorCode: code, error: AI_ERROR_COPY[code], updatedAt: new Date() })
        .where(processing)
        .catch(() => undefined);
    }
  }

  return new Hono<AuthEnv>()
    .post(
      "/imports/smart",
      bodyLimit({ maxSize: maxBytes + 64 * 1024, onError: (c) => c.json(tooLarge, 413) }),
      async (c) => {
        const user = c.var.user;
        const form = await c.req.parseBody();
        const file = form.file;
        if (!(file instanceof File)) return unprocessable(c, "Choose a file");
        let preferredAccountId: string | null = null;
        if (form.accountId !== undefined && form.accountId !== "") {
          const account = isUuid(form.accountId) ? await deps.accounts.get(user.id, form.accountId) : null;
          if (!account) return notFound(c);
          preferredAccountId = account.id;
        }
        if (file.size > maxBytes) return c.json(tooLarge, 413);

        const bytes = new Uint8Array(await file.arrayBuffer());
        const detected = detectFileType(bytes);
        if (!detected.ok) return unprocessable(c, detected.error);
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const meta = {
          userId: user.id,
          filename: (file.name || "statement").slice(0, 120),
          fileType: detected.type,
          fileSha256: sha256,
          sizeBytes: bytes.length,
          expiresAt: new Date(Date.now() + DRAFT_TTL_MS),
        };

        // Fast path: a Revolut CSV is parsed deterministically. No AI, consent or limit.
        if (detected.type === "revolut_csv") {
          let parsed;
          try {
            parsed = selectImportable(parseRevolutCsv(detected.text!));
          } catch (e) {
            if (e instanceof RevolutCsvError) return unprocessable(c, e.message);
            throw e;
          }
          // Same clean-up as the AI path, so every included row can be committed: zero
          // amounts are skipped, descriptions are cleaned and cut to the commit limit.
          const usable = parsed.rows.flatMap((r) => {
            const description = cleanText(r.description, DESCRIPTION_MAX);
            return r.amountMinor !== 0 && description ? [{ ...r, description }] : [];
          });
          const dropped = parsed.rows.length - usable.length;
          const rows = await service.buildRows(
            user.id,
            {
              document: { institution: "Revolut" },
              rows: usable.map((r) => ({
                date: r.completedDate,
                amountMinor: r.amountMinor,
                currency: r.currency,
                description: r.description,
                merchant: null,
                category: null,
                isTransfer: r.isTransfer,
                confidence: 1,
              })),
            },
            preferredAccountId,
          );
          const again = await service.sameFileWarning(user.id, sha256);
          const currencies = [...new Set(parsed.rows.map((r) => r.currency))];
          const [draft] = await db
            .insert(importDrafts)
            .values({
              ...meta,
              status: "ready",
              document: {
                kind: "bank_statement",
                institution: "Revolut",
                accountLabel: null,
                currency: currencies.length === 1 ? currencies[0] : null,
                periodFrom: null,
                periodTo: null,
              },
              rows,
              skipped: parsed.skipped + dropped,
              warnings: again ? [again] : [],
            })
            .returning({ id: importDrafts.id, status: importDrafts.status });
          return c.json(draft!, 202);
        }

        const guard = await guardAi(c, ai, usage);
        if ("response" in guard) return guard.response;
        const rt = guard.ai;

        // Reserve the run first (serialised per user): in-flight runs count toward the cap
        // and the daily limit even if their draft is deleted before they finish.
        const reserved = await usage.reserve(user.id, "extract", {
          perDay: rt.config.limits.importsPerDay,
          inFlight: MAX_PROCESSING,
        });
        if (!reserved.ok) return rateLimited(c, reserved.retryAfter);
        if (!rt.queue.canAccept()) {
          await usage.release(reserved.runId);
          return aiFailure(c, new AiError("busy"));
        }
        const [draft] = await db
          .insert(importDrafts)
          .values({ ...meta, status: "processing" })
          .returning({ id: importDrafts.id, status: importDrafts.status });
        void runExtraction({
          draftId: draft!.id,
          userId: user.id,
          base: user.baseCurrency,
          bytes,
          text: detected.text,
          type: detected.type,
          sha256,
          preferredAccountId,
          runId: reserved.runId,
          warnings: detected.warnings ?? [],
        });
        return c.json(draft!, 202);
      },
    )
    .get("/imports/smart", async (c) => {
      const userId = c.var.user.id;
      const rows = await db
        .select({
          id: importDrafts.id,
          filename: importDrafts.filename,
          status: importDrafts.status,
          createdAt: importDrafts.createdAt,
          rowCount: sql<number>`coalesce(jsonb_array_length(${importDrafts.rows}), 0)::int`,
        })
        .from(importDrafts)
        .where(
          and(
            eq(importDrafts.userId, userId),
            sql`${importDrafts.status} <> 'committed'`,
            sql`${importDrafts.expiresAt} > now()`,
            gte(importDrafts.createdAt, new Date(Date.now() - DRAFT_TTL_MS)),
          ),
        )
        .orderBy(desc(importDrafts.createdAt));
      return c.json({ items: rows });
    })
    .get("/imports/smart/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id)) return notFound(c);
      const [draft] = await db.select(draftColumns).from(importDrafts).where(live(c.var.user.id, id));
      if (!draft) return notFound(c);
      return c.json(draft);
    })
    .post("/imports/smart/:id/commit", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id)) return notFound(c);
      const body = await readJson(c);
      try {
        return c.json(await service.commit(c.var.user.id, id, body.rows));
      } catch (e) {
        if (e instanceof CommitError) return c.json(e.body, e.status);
        throw e;
      }
    })
    .delete("/imports/smart/:id", async (c) => {
      const id = c.req.param("id");
      if (!isUuid(id)) return notFound(c);
      if (!(await service.discard(c.var.user.id, id))) return notFound(c);
      return c.body(null, 204);
    });
}
