import { isValidIsoDate, isValidMonth } from "@money/core";
import { Hono } from "hono";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { AccountsRepo } from "../repos/accounts";
import type { CategoriesRepo } from "../repos/categories";
import { InvalidCursorError, type TransactionPatch, type TransactionsRepo } from "../repos/transactions";
import type { Categoriser } from "../services/categoriser";
import type { FxService } from "../services/fx";
import type { TransactionJson } from "../repos/transactions";
import type { AuthEnv } from "../types";

const MAX_DESCRIPTION = 200;
const MAX_NOTE = 500;
/** Fields a bank-sourced transaction may change (PRD FR-5). */
const BANK_EDITABLE = new Set(["categoryId", "note", "applyToMerchant"]);

type Body = Record<string, unknown>;

/** Checks the fields present in `body`; returns the PRD error message or null. */
function fieldError(body: Body): string | null {
  if ("amount" in body) {
    if (body.amount === 0) return "Amount cannot be zero";
    if (!Number.isInteger(body.amount)) return "Enter a valid amount";
  }
  if ("date" in body && !isValidIsoDate(body.date)) return "Enter a valid date";
  if ("description" in body) {
    if (typeof body.description !== "string" || !body.description.trim()) return "Description is required";
    if (body.description.trim().length > MAX_DESCRIPTION) {
      return `Description must be at most ${MAX_DESCRIPTION} characters`;
    }
  }
  if ("note" in body && body.note !== null) {
    if (typeof body.note !== "string") return "Enter a valid note";
    if (body.note.length > MAX_NOTE) return `Note must be at most ${MAX_NOTE} characters`;
  }
  return null;
}

export function transactionRoutes(
  repo: TransactionsRepo,
  accountsRepo: AccountsRepo,
  categoriesRepo: CategoriesRepo,
  categoriser: Categoriser,
  fx: FxService,
) {
  /** Adds the amount in the user's base currency (null when it is already the base). */
  async function withBase<T extends TransactionJson>(base: string, items: T[]) {
    if (!items.length) return [];
    const maxDate = items.reduce((m, t) => (t.date > m ? t.date : m), items[0]!.date);
    const toBase = await fx.converter(base, [...new Set(items.map((t) => t.currency))], maxDate);
    return items.map((t) => ({
      ...t,
      baseAmount: t.currency === base ? null : toBase(t.amount, t.currency, t.date),
      baseCurrency: base,
    }));
  }
  const one = async (base: string, t: TransactionJson | null) => (t ? (await withBase(base, [t]))[0]! : null);

  /** Resolves `categoryId` from a body: undefined = not given, null = clear, string = the user's category. */
  async function resolveCategory(userId: string, body: Body): Promise<{ ok: true; id?: string | null } | { ok: false }> {
    if (!("categoryId" in body)) return { ok: true };
    if (body.categoryId === null) return { ok: true, id: null };
    if (!isUuid(body.categoryId) || !(await categoriesRepo.get(userId, body.categoryId))) return { ok: false };
    return { ok: true, id: body.categoryId };
  }

  return new Hono<AuthEnv>()
    .get("/transactions", async (c) => {
      const userId = c.var.user.id;
      const { month, category, account, q, cursor } = c.req.query();
      if (month !== undefined && !isValidMonth(month)) return unprocessable(c, "Enter a valid month");
      if (category !== undefined && (!isUuid(category) || !(await categoriesRepo.get(userId, category)))) {
        return unprocessable(c, "Unknown category");
      }
      if (account !== undefined && (!isUuid(account) || !(await accountsRepo.get(userId, account)))) {
        return unprocessable(c, "Unknown account");
      }
      try {
        const page = await repo.list(userId, { month, categoryId: category, accountId: account, q, cursor });
        return c.json({ items: await withBase(c.var.user.baseCurrency, page.items), nextCursor: page.nextCursor });
      } catch (e) {
        if (e instanceof InvalidCursorError) return unprocessable(c, "Invalid cursor");
        throw e;
      }
    })
    .post("/transactions", async (c) => {
      const userId = c.var.user.id;
      const body = await readJson(c);
      const account = isUuid(body.accountId) ? await accountsRepo.get(userId, body.accountId) : null;
      if (!account) return notFound(c);
      const required = { amount: body.amount, date: body.date, description: body.description, ...body };
      const err = fieldError(required);
      if (err) return unprocessable(c, err);
      const category = await resolveCategory(userId, body);
      if (!category.ok) return unprocessable(c, "Unknown category");
      const created = await repo.create(userId, {
        accountId: account.id,
        date: body.date as string,
        amount: body.amount as number,
        currency: account.currency,
        description: (body.description as string).trim(),
        categoryId: category.id ?? null,
        categorySource: category.id ? "user" : null,
        source: "manual",
        note: (body.note as string | null | undefined) ?? null,
      });
      return c.json(await one(c.var.user.baseCurrency, created), 201);
    })
    .get("/transactions/:id", async (c) => {
      const id = c.req.param("id");
      const t = isUuid(id) ? await repo.get(c.var.user.id, id) : null;
      return t ? c.json(await one(c.var.user.baseCurrency, t)) : notFound(c);
    })
    .patch("/transactions/:id", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      const existing = isUuid(id) ? await repo.get(userId, id) : null;
      if (!existing) return notFound(c);
      const body = await readJson(c);
      if (existing.source === "bank" && Object.keys(body).some((k) => !BANK_EDITABLE.has(k))) {
        return unprocessable(c, "Bank transactions can only change category and note");
      }
      const err = fieldError(body);
      if (err) return unprocessable(c, err);
      const category = await resolveCategory(userId, body);
      if (!category.ok) return unprocessable(c, "Unknown category");

      const patch: TransactionPatch = {};
      if ("amount" in body) patch.amount = body.amount as number;
      if ("date" in body) patch.date = body.date as string;
      if ("description" in body) patch.description = (body.description as string).trim();
      if ("note" in body) patch.note = body.note as string | null;
      if (category.id !== undefined) {
        patch.categoryId = category.id;
        patch.categorySource = "user"; // set by hand: rules never overwrite it
      }
      const updated = await repo.update(userId, id, patch);
      // "Always categorise <merchant> as <category>" (PRD US-008).
      if (body.applyToMerchant === true && category.id) await categoriser.learn(userId, existing.description, category.id);
      return c.json(await one(c.var.user.baseCurrency, updated));
    })
    .post("/transactions/:id/mark-transfer", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      const body = await readJson(c);
      const a = isUuid(id) ? await repo.get(userId, id) : null;
      const b = isUuid(body.counterpartId) ? await repo.get(userId, body.counterpartId) : null;
      if (!a || !b) return notFound(c);
      if (a.accountId === b.accountId) return unprocessable(c, "A transfer needs two different accounts");
      if (Math.sign(a.amount) === Math.sign(b.amount)) {
        return unprocessable(c, "A transfer needs one outgoing and one incoming transaction");
      }
      await repo.linkTransfer(userId, a.id, b.id);
      const legs = [await repo.get(userId, a.id), await repo.get(userId, b.id)].filter((t): t is TransactionJson => t !== null);
      return c.json({ items: await withBase(c.var.user.baseCurrency, legs) });
    })
    .delete("/transactions/:id", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      const existing = isUuid(id) ? await repo.get(userId, id) : null;
      if (!existing) return notFound(c);
      if (existing.source === "bank") return unprocessable(c, "Bank transactions cannot be deleted");
      await repo.remove(userId, id);
      return c.body(null, 204);
    });
}
