import { DESCRIPTION_MAX, isValidIsoDate, normaliseMerchant, textLength, type ExtractedDocument, type ExtractedRow } from "@money/core";
import { withDedupeKeys } from "@money/core/revolut-csv";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { importDrafts, imports, transactions } from "../db/schema";
import { isUuid } from "../http";
import type { AccountJson, AccountsRepo } from "../repos/accounts";
import type { CategoriesRepo } from "../repos/categories";
import type { Categoriser } from "./categoriser";
import type { RecurringService } from "./recurring";

/** A row of a Smart import draft (stored in import_drafts.rows and returned as-is). */
export interface DraftRow {
  /** Stable index within the draft. */
  i: number;
  date: string;
  /** Minor units, signed. */
  amount: number;
  currency: string;
  description: string;
  merchant: string | null;
  /** Suggestion; null when no account fits. */
  accountId: string | null;
  categoryId: string | null;
  categorySource: "rule" | "ai" | null;
  /** 1 for the Revolut fast path. */
  confidence: number;
  isTransfer: boolean;
  /** Opposite-amount transaction in another own account (±2 days). */
  transferMatchId: string | null;
  duplicate: "exact" | "likely" | null;
  duplicateOfId: string | null;
  /** Default: duplicate === null. */
  include: boolean;
}

export interface CommitEdit {
  i: number;
  include?: boolean;
  accountId?: string | null;
  date?: string;
  amount?: number;
  description?: string;
  categoryId?: string | null;
  isTransfer?: boolean;
  learn?: boolean;
}

export interface ImportResult {
  imported: number;
  duplicates: number;
  skipped: number;
}

/** Model suggestions below this confidence get no category. */
export const AI_CATEGORY_MIN_CONFIDENCE = 0.6;
export const DRAFT_TTL_MS = 7 * 24 * 3600_000;
const DAY_MS = 24 * 3600_000;

interface FinalRow {
  draft: DraftRow;
  accountId: string;
  date: string;
  amount: number;
  description: string;
  currency: string;
  categoryId: string | null;
  categorySource: string | null;
  isTransfer: boolean;
  learn: boolean;
}

/** A commit that can't go ahead: HTTP status and JSON body. */
export class CommitError extends Error {
  constructor(
    readonly status: 404 | 409 | 422,
    readonly body: { error: string; code?: string },
  ) {
    super(body.error);
  }
}

function dayDiff(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function firstWord(description: string): string {
  return normaliseMerchant(description).split(" ")[0] ?? "";
}

/** "3 Nov 2026" */
function formatDay(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

export interface SmartImportDeps {
  db: Db;
  accounts: AccountsRepo;
  categories: CategoriesRepo;
  categoriser: Categoriser;
  recurring: RecurringService;
}

export function smartImportService(deps: SmartImportDeps) {
  const { db } = deps;

  /** Account suggestion: the upload's account, the only one in the currency, or the one named like the institution. */
  function suggestAccount(
    accounts: AccountJson[],
    currency: string,
    preferred: AccountJson | null,
    institution: string | null,
  ): string | null {
    if (preferred && preferred.currency === currency) return preferred.id;
    const same = accounts.filter((a) => a.currency === currency);
    if (same.length === 1) return same[0]!.id;
    if (institution) {
      const inst = institution.toLowerCase();
      const named = same.filter((a) => a.name.toLowerCase().includes(inst));
      if (named.length >= 1) return named[0]!.id;
    }
    return null;
  }

  return {
    /**
     * Turns extracted rows into draft rows: account suggestion, category (rules first,
     * then the model's suggestion), exact and likely duplicates, transfer matches.
     * Deterministic; the model decides none of this.
     */
    async buildRows(
      userId: string,
      extraction: { document: Pick<ExtractedDocument, "institution">; rows: ExtractedRow[] },
      preferredAccountId: string | null,
    ): Promise<DraftRow[]> {
      const accounts = await deps.accounts.list(userId);
      const preferred = accounts.find((a) => a.id === preferredAccountId) ?? null;
      const categoryOf = await deps.categoriser.forUser(userId);
      const categoryIds = new Map((await deps.categories.list(userId)).map((c) => [c.name.toLowerCase(), c.id]));

      const rows: DraftRow[] = extraction.rows.map((r, i) => {
        const accountId = suggestAccount(accounts, r.currency, preferred, extraction.document.institution);
        let categoryId: string | null = null;
        let categorySource: DraftRow["categorySource"] = null;
        if (!r.isTransfer) {
          const ruled = categoryOf(r.description) ?? (r.merchant ? categoryOf(r.merchant) : null);
          if (ruled) {
            categoryId = ruled;
            categorySource = "rule";
          } else if (r.category && r.confidence >= AI_CATEGORY_MIN_CONFIDENCE) {
            categoryId = categoryIds.get(r.category.toLowerCase()) ?? null;
            categorySource = categoryId ? "ai" : null;
          }
        }
        return {
          i,
          date: r.date,
          amount: r.amountMinor,
          currency: r.currency,
          description: r.description,
          merchant: r.merchant,
          accountId,
          categoryId,
          categorySource,
          confidence: r.confidence,
          isTransfer: r.isTransfer,
          transferMatchId: null,
          duplicate: null,
          duplicateOfId: null,
          include: true,
        };
      });
      if (!rows.length) return rows;

      const dates = rows.map((r) => r.date).sort();
      const existing = await db
        .select({
          id: transactions.id,
          accountId: transactions.accountId,
          date: transactions.date,
          amount: transactions.amountMinor,
          currency: transactions.currency,
          description: transactions.description,
          dedupeKey: transactions.dedupeKey,
          transferPairId: transactions.transferPairId,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            gte(transactions.date, shiftDate(dates[0]!, -3)),
            lte(transactions.date, shiftDate(dates.at(-1)!, 3)),
          ),
        )
        .orderBy(transactions.date, transactions.createdAt);

      // Exact: the same dedupe key, or (for rows entered by hand, which have none) the same
      // account, date, amount and normalised description, counting repeats in the file.
      const byKey = new Map(existing.filter((t) => t.dedupeKey).map((t) => [`${t.accountId}|${t.dedupeKey}`, t.id]));
      const identity = (accountId: string, date: string, amount: number, description: string) =>
        `${accountId}|${date}|${amount}|${normaliseMerchant(description)}`;
      const byIdentity = new Map<string, string[]>();
      for (const t of existing) {
        const k = identity(t.accountId, t.date, t.amount, t.description);
        byIdentity.set(k, [...(byIdentity.get(k) ?? []), t.id]);
      }
      const accountIds = [...new Set(rows.map((r) => r.accountId).filter((a): a is string => a !== null))];
      for (const accountId of accountIds) {
        const group = rows.filter((r) => r.accountId === accountId);
        const keyed = withDedupeKeys(
          accountId,
          group.map((r) => ({ completedDate: r.date, amountMinor: r.amount, description: r.description })),
        );
        const seen = new Map<string, number>();
        group.forEach((r, idx) => {
          const k = identity(accountId, r.date, r.amount, r.description);
          const n = seen.get(k) ?? 0;
          seen.set(k, n + 1);
          const dupOf = byKey.get(`${accountId}|${keyed[idx]!.dedupeKey}`) ?? byIdentity.get(k)?.[n];
          if (dupOf) {
            r.duplicate = "exact";
            r.duplicateOfId = dupOf;
          }
        });
      }

      // Likely: same account and amount, within ±3 days, same first merchant word.
      for (const r of rows) {
        if (r.duplicate || !r.accountId) continue;
        const word = firstWord(r.description);
        if (!word) continue;
        const twin = existing.find(
          (t) => t.accountId === r.accountId && t.amount === r.amount && dayDiff(t.date, r.date) <= 3 && firstWord(t.description) === word,
        );
        if (twin) {
          r.duplicate = "likely";
          r.duplicateOfId = twin.id;
        }
      }

      // Transfer: the opposite amount in another own account, same currency, ±2 days, not paired yet.
      const used = new Set<string>();
      for (const r of rows) {
        if (r.duplicate === "exact") continue;
        const match = existing.find(
          (t) =>
            !used.has(t.id) &&
            t.transferPairId === null &&
            t.accountId !== r.accountId &&
            t.currency === r.currency &&
            t.amount === -r.amount &&
            dayDiff(t.date, r.date) <= 2,
        );
        if (match) {
          used.add(match.id);
          r.transferMatchId = match.id;
          r.isTransfer = true;
          r.categoryId = null;
          r.categorySource = null;
        }
      }

      for (const r of rows) r.include = r.duplicate === null;
      return rows;
    },

    /** "You imported this file on 3 Nov 2026." when a committed draft had the same bytes (90 days). */
    async sameFileWarning(userId: string, sha256: string): Promise<string | null> {
      const [prev] = await db
        .select({ at: importDrafts.createdAt })
        .from(importDrafts)
        .where(
          and(
            eq(importDrafts.userId, userId),
            eq(importDrafts.fileSha256, sha256),
            eq(importDrafts.status, "committed"),
            gte(importDrafts.createdAt, new Date(Date.now() - 90 * DAY_MS)),
          ),
        )
        .orderBy(desc(importDrafts.createdAt))
        .limit(1);
      return prev ? `You imported this file on ${formatDay(prev.at)}.` : null;
    },

    /**
     * Commits a ready draft with the user's edits. All or nothing: one invalid included
     * row rejects the whole commit.
     */
    async commit(userId: string, draftId: string, edits: unknown): Promise<ImportResult> {
      const [draft] = await db
        .select()
        .from(importDrafts)
        .where(and(eq(importDrafts.id, draftId), eq(importDrafts.userId, userId), sql`${importDrafts.expiresAt} > now()`));
      if (!draft) throw new CommitError(404, { error: "Not found" });
      if (draft.status === "committed") throw new CommitError(409, { error: "This file is already imported", code: "ALREADY_COMMITTED" });
      if (draft.status !== "ready") throw new CommitError(409, { error: "This file isn't ready yet", code: "NOT_READY" });

      const draftRows = (draft.rows as DraftRow[] | null) ?? [];
      const byIndex = new Map(draftRows.map((r) => [r.i, r]));
      const changes = new Map<number, CommitEdit>();
      if (edits !== undefined && !Array.isArray(edits)) throw new CommitError(422, { error: "rows must be a list" });
      for (const e of (edits as unknown[] | undefined) ?? []) {
        const edit = e as CommitEdit;
        if (typeof e !== "object" || e === null || !Number.isInteger(edit.i) || !byIndex.has(edit.i)) {
          throw new CommitError(422, { error: "Unknown row in the edit list" });
        }
        changes.set(edit.i, edit);
      }

      const accounts = new Map((await deps.accounts.list(userId)).map((a) => [a.id, a]));
      const categories = new Set((await deps.categories.list(userId)).map((c) => c.id));
      const final: FinalRow[] = [];
      for (const r of draftRows) {
        const e = changes.get(r.i) ?? { i: r.i };
        const include = e.include === undefined ? r.include : e.include === true;
        if (!include) continue;
        const row = `Row ${r.i + 1}`;
        const accountId = e.accountId !== undefined ? e.accountId : r.accountId;
        if (accountId === null) throw new CommitError(422, { error: `${row} needs an account. Pick one.` });
        const account = isUuid(accountId) ? accounts.get(accountId) : undefined;
        if (!account) throw new CommitError(404, { error: "Not found" });
        const categoryChanged = e.categoryId !== undefined && e.categoryId !== r.categoryId;
        const categoryId = e.categoryId !== undefined ? e.categoryId : r.categoryId;
        if (categoryId !== null && !(isUuid(categoryId) && categories.has(categoryId))) throw new CommitError(404, { error: "Not found" });
        const date = e.date ?? r.date;
        if (!isValidIsoDate(date)) throw new CommitError(422, { error: `${row} has an invalid date` });
        const amount = e.amount ?? r.amount;
        if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 1_000_000_000) {
          throw new CommitError(422, { error: `${row} has an invalid amount` });
        }
        const description = typeof e.description === "string" ? e.description.trim() : r.description;
        if (typeof description !== "string" || textLength(description) < 1 || textLength(description) > DESCRIPTION_MAX) {
          throw new CommitError(422, { error: `${row} needs a description of 1 to ${DESCRIPTION_MAX} characters` });
        }
        if (r.currency !== account.currency) {
          throw new CommitError(422, {
            error: `${row} is ${r.currency} but ${account.name} is ${account.currency}. Pick another account.`,
          });
        }
        const isTransfer = e.isTransfer !== undefined ? e.isTransfer === true : r.isTransfer;
        const finalCategory = isTransfer ? null : categoryId;
        final.push({
          draft: r,
          accountId: account.id,
          date,
          amount,
          description,
          currency: r.currency,
          categoryId: finalCategory,
          categorySource: finalCategory ? (categoryChanged ? "user" : (r.categorySource ?? "user")) : null,
          isTransfer,
          learn: e.learn === true && finalCategory !== null,
        });
      }
      if (!final.length) throw new CommitError(422, { error: "Select at least one transaction" });

      const source = draft.fileType === "revolut_csv" ? "csv" : "smart";
      const skipped = draftRows.length - final.length + draft.skipped;
      const result = await db.transaction(async (tx) => {
        const claimed = await tx
          .update(importDrafts)
          .set({ status: "committed", updatedAt: new Date() })
          .where(and(eq(importDrafts.id, draft.id), eq(importDrafts.status, "ready")))
          .returning({ id: importDrafts.id });
        if (!claimed.length) throw new CommitError(409, { error: "This file is already imported", code: "ALREADY_COMMITTED" });

        let imported = 0;
        const perAccount: { accountId: string; imported: number; duplicates: number }[] = [];
        for (const accountId of [...new Set(final.map((f) => f.accountId))]) {
          const group = final.filter((f) => f.accountId === accountId);
          const keyed = withDedupeKeys(
            accountId,
            group.map((f) => ({ completedDate: f.date, amountMinor: f.amount, description: f.description, f })),
          );
          const inserted = await tx
            .insert(transactions)
            .values(
              keyed.map(({ f, dedupeKey }) => ({
                userId,
                accountId,
                date: f.date,
                amountMinor: f.amount,
                currency: f.currency,
                description: f.description,
                categoryId: f.categoryId,
                categorySource: f.categorySource,
                source,
                isTransfer: f.isTransfer ? 1 : 0,
                dedupeKey,
              })),
            )
            .onConflictDoNothing({ target: [transactions.accountId, transactions.dedupeKey] })
            .returning({ id: transactions.id, dedupeKey: transactions.dedupeKey });
          imported += inserted.length;
          perAccount.push({ accountId, imported: inserted.length, duplicates: group.length - inserted.length });

          // Pair transfers whose match is still free (same user, other account, opposite amount).
          const idByKey = new Map(inserted.map((t) => [t.dedupeKey, t.id]));
          for (const { f, dedupeKey } of keyed) {
            const newId = idByKey.get(dedupeKey);
            const matchId = f.draft.transferMatchId;
            if (!newId || !f.isTransfer || !matchId) continue;
            const paired = await tx
              .update(transactions)
              .set({ isTransfer: 1, transferPairId: newId })
              .where(
                and(
                  eq(transactions.id, matchId),
                  eq(transactions.userId, userId),
                  sql`${transactions.transferPairId} is null`,
                  sql`${transactions.accountId} <> ${accountId}`,
                  eq(transactions.amountMinor, -f.amount),
                ),
              )
              .returning({ id: transactions.id });
            if (paired.length) {
              await tx.update(transactions).set({ transferPairId: matchId, categoryId: null, categorySource: null }).where(eq(transactions.id, newId));
            }
          }
        }

        const result = { imported, duplicates: final.length - imported, skipped };
        await tx.insert(imports).values(
          perAccount.map((p, idx) => ({
            userId,
            accountId: p.accountId,
            filename: draft.filename,
            imported: p.imported,
            duplicates: p.duplicates,
            skipped: idx === 0 ? skipped : 0,
          })),
        );
        await tx.update(importDrafts).set({ result, updatedAt: new Date() }).where(eq(importDrafts.id, draft.id));
        return result;
      });

      for (const f of final) {
        if (f.learn && f.categoryId) await deps.categoriser.learn(userId, f.description, f.categoryId);
      }
      if (result.imported) await deps.recurring.refresh(userId);
      return result;
    },

    /** Removes a draft; a committed one is kept (for the same-file warning) but hidden. */
    async discard(userId: string, draftId: string): Promise<boolean> {
      const owned = and(eq(importDrafts.id, draftId), eq(importDrafts.userId, userId));
      const hidden = await db
        .update(importDrafts)
        .set({ expiresAt: new Date(), updatedAt: new Date() })
        .where(and(owned, eq(importDrafts.status, "committed"), sql`${importDrafts.expiresAt} > now()`))
        .returning({ id: importDrafts.id });
      if (hidden.length) return true;
      const deleted = await db
        .delete(importDrafts)
        .where(and(owned, sql`${importDrafts.status} <> 'committed'`, sql`${importDrafts.expiresAt} > now()`))
        .returning({ id: importDrafts.id });
      return deleted.length > 0;
    },
  };
}

export type SmartImportService = ReturnType<typeof smartImportService>;
