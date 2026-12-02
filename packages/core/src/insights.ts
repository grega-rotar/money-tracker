import { cleanProse, cleanText } from "./ai-text";
import type { Validated } from "./ai-extract";
import { UNCATEGORISED_LABEL } from "./categories";
import { normaliseMerchant } from "./categorise";
import { addMonths } from "./dates";

/**
 * AI spending analyzer: the minimal aggregate a model sees (no account names, ids, notes
 * or emails), and validators for what it writes back. Amounts are integer minor units in
 * the user's base currency; every spend is positive.
 */

export const MERCHANT_NAME_MAX = 40;
export const ASK_QUESTION_MAX = 300;
export const ASK_ANSWER_MAX = 700;
const TEXT_MAX = 200;
const TITLE_MAX = 50;
const HEADLINE_MAX = 90;
const SUMMARY_MAX = 320;

export interface InsightInputRow {
  date: string;
  /** Minor units in the user's base currency, sign kept. */
  amountBase: number;
  category: string | null;
  /** normaliseMerchant(description) */
  merchant: string;
}

export type BudgetState = "ok" | "warning" | "over";

export interface InsightPayload {
  month: string;
  currency: string;
  daysElapsed: number;
  daysInMonth: number;
  totals: { income: number; spent: number; net: number; prevSpent: number; avg3Spent: number };
  categories: {
    name: string;
    spent: number;
    prevSpent: number;
    avg3Spent: number;
    count: number;
    budget: number | null;
    budgetStatus: BudgetState | null;
  }[];
  merchants: { name: string; spent: number; count: number; prevSpent: number; category: string | null }[];
  newMerchants: { name: string; spent: number; category: string | null }[];
  largest: { date: string; merchant: string; amount: number; category: string | null }[];
  recurring: { name: string; amount: number; currency: string; nextExpected: string }[];
  trend: { month: string; income: number; spent: number }[];
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
}

function merchantName(m: string): string {
  return normaliseMerchant(m).slice(0, MERCHANT_NAME_MAX).trim();
}

function round(n: number): number {
  return Math.round(n);
}

/** Builds the payload for `month` from rows covering month-5 … month. Pure. */
export function buildInsightPayload(input: {
  month: string;
  today: string;
  base: string;
  rows: InsightInputRow[];
  budgets: { category: string; amount: number; status: BudgetState }[];
  recurring: InsightPayload["recurring"];
}): InsightPayload {
  const { month } = input;
  const dim = daysInMonth(month);
  const currentMonth = input.today.slice(0, 7);
  const daysElapsed = month < currentMonth ? dim : month === currentMonth ? Number(input.today.slice(8, 10)) : 0;
  const prev = addMonths(month, -1);
  const prior3 = new Set([addMonths(month, -1), addMonths(month, -2), addMonths(month, -3)]);

  const rows = input.rows.map((r) => ({
    ...r,
    month: r.date.slice(0, 7),
    merchant: merchantName(r.merchant),
    category: r.category ?? UNCATEGORISED_LABEL,
  }));
  const out = rows.filter((r) => r.amountBase < 0);
  const spentIn = (m: string, pick: (r: (typeof rows)[number]) => boolean = () => true) =>
    out.filter((r) => r.month === m && pick(r)).reduce((s, r) => s - r.amountBase, 0);
  const avg3 = (pick?: (r: (typeof rows)[number]) => boolean) =>
    round([...prior3].reduce((s, m) => s + spentIn(m, pick), 0) / 3);

  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i - 5);
    return {
      month: m,
      income: rows.filter((r) => r.month === m && r.amountBase > 0).reduce((s, r) => s + r.amountBase, 0),
      spent: spentIn(m),
    };
  });
  const current = trend.at(-1)!;
  const totals = {
    income: current.income,
    spent: current.spent,
    net: current.income - current.spent,
    prevSpent: spentIn(prev),
    avg3Spent: avg3(),
  };

  const inMonth = out.filter((r) => r.month === month);
  const budgets = new Map(input.budgets.map((b) => [b.category.toLowerCase(), b]));
  const categoryNames = [...new Set(inMonth.map((r) => r.category))];
  const categories = categoryNames
    .map((name) => {
      const is = (r: (typeof rows)[number]) => r.category === name;
      const b = budgets.get(name.toLowerCase());
      return {
        name,
        spent: spentIn(month, is),
        prevSpent: spentIn(prev, is),
        avg3Spent: avg3(is),
        count: inMonth.filter(is).length,
        budget: b ? b.amount : null,
        budgetStatus: b ? b.status : null,
      };
    })
    .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name))
    .slice(0, 12);

  /** The most frequent category of a merchant's rows (null for uncategorised). */
  const categoryOf = (merchant: string): string | null => {
    const counts = new Map<string, number>();
    for (const r of inMonth) if (r.merchant === merchant) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
    const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return !best || best[0] === UNCATEGORISED_LABEL ? null : best[0];
  };

  const merchantNames = [...new Set(inMonth.map((r) => r.merchant))].filter(Boolean);
  const allMerchants = merchantNames
    .map((name) => {
      const is = (r: (typeof rows)[number]) => r.merchant === name;
      return {
        name,
        spent: spentIn(month, is),
        count: inMonth.filter(is).length,
        prevSpent: spentIn(prev, is),
        category: categoryOf(name),
      };
    })
    .sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name));

  const seenBefore = new Set(out.filter((r) => prior3.has(r.month)).map((r) => r.merchant));
  const newMerchants = allMerchants
    .filter((m) => !seenBefore.has(m.name) && m.spent * 50 >= totals.spent && totals.spent > 0)
    .slice(0, 5)
    .map(({ name, spent, category }) => ({ name, spent, category }));

  const largest = [...inMonth]
    .sort((a, b) => a.amountBase - b.amountBase || a.date.localeCompare(b.date))
    .slice(0, 5)
    .map((r) => ({
      date: r.date,
      merchant: r.merchant,
      amount: -r.amountBase,
      category: r.category === UNCATEGORISED_LABEL ? null : r.category,
    }));

  const recurring = input.recurring.slice(0, 15).map((r) => ({
    name: cleanText(r.name, MERCHANT_NAME_MAX),
    amount: r.amount,
    currency: r.currency,
    nextExpected: r.nextExpected,
  }));

  return {
    month,
    currency: input.base,
    daysElapsed,
    daysInMonth: dim,
    totals,
    categories,
    merchants: allMerchants.slice(0, 15),
    newMerchants,
    largest,
    recurring,
    trend,
  };
}

/* ------------------------------------------------------------------ */
/* Model output                                                        */
/* ------------------------------------------------------------------ */

export interface Insights {
  headline: string;
  summary: string;
  changes: { category: string; direction: "up" | "down"; text: string }[];
  unusual: { merchant: string; text: string }[];
  subscriptions: { name: string; text: string }[];
  budgetRisks: { category: string; level: "watch" | "over"; text: string }[];
  tips: { title: string; text: string; category: string | null }[];
}

export interface AskAnswer {
  answer: string;
  categories: string[];
}

const str = { type: "string" } as const;
const item = (props: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(props),
  properties: props,
});

export const INSIGHTS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "summary", "changes", "unusual", "subscriptions", "budgetRisks", "tips"],
  properties: {
    headline: { type: "string", maxLength: HEADLINE_MAX },
    summary: { type: "string", maxLength: SUMMARY_MAX },
    changes: {
      type: "array",
      maxItems: 3,
      items: item({ category: str, direction: { type: "string", enum: ["up", "down"] }, text: str }),
    },
    unusual: { type: "array", maxItems: 3, items: item({ merchant: str, text: str }) },
    subscriptions: { type: "array", maxItems: 4, items: item({ name: str, text: str }) },
    budgetRisks: {
      type: "array",
      maxItems: 3,
      items: item({ category: str, level: { type: "string", enum: ["watch", "over"] }, text: str }),
    },
    tips: {
      type: "array",
      minItems: 3,
      maxItems: 5,
      items: item({ title: str, text: str, category: { type: ["string", "null"] } }),
    },
  },
} as const;

export const ASK_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "categories"],
  properties: {
    answer: { type: "string", maxLength: ASK_ANSWER_MAX },
    categories: { type: "array", maxItems: 3, items: str },
  },
} as const;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Case-insensitive lookup returning the canonical spelling. */
function lookup(names: Iterable<string>): (v: unknown) => string | null {
  const map = new Map<string, string>();
  for (const n of names) map.set(n.toLowerCase(), n);
  return (v) => (typeof v === "string" ? (map.get(v.trim().toLowerCase()) ?? null) : null);
}

function list(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter(isObject) : [];
}

/** Validates and clamps the model's insights against the payload it was given. */
export function validateInsights(raw: unknown, payload: InsightPayload): Validated<Insights> {
  if (!isObject(raw)) return { ok: false, error: "Not an object" };
  const category = lookup(payload.categories.map((c) => c.name));
  const merchant = lookup([
    ...payload.merchants.map((m) => m.name),
    ...payload.newMerchants.map((m) => m.name),
    ...payload.largest.map((m) => m.merchant),
  ]);
  const subscription = lookup(payload.recurring.map((r) => r.name));
  const text = (v: unknown) => cleanProse(v, TEXT_MAX);

  const headline = cleanProse(raw.headline, HEADLINE_MAX);
  if (!headline) return { ok: false, error: "Missing headline" };

  const changes = list(raw.changes)
    .map((c) => ({
      category: category(c.category),
      direction: c.direction === "up" || c.direction === "down" ? c.direction : null,
      text: text(c.text),
    }))
    .filter((c): c is Insights["changes"][number] => Boolean(c.category && c.direction && c.text))
    .slice(0, 3);
  const unusual = list(raw.unusual)
    .map((u) => ({ merchant: merchant(u.merchant), text: text(u.text) }))
    .filter((u): u is Insights["unusual"][number] => Boolean(u.merchant && u.text))
    .slice(0, 3);
  const subscriptions = list(raw.subscriptions)
    .map((s) => ({ name: subscription(s.name), text: text(s.text) }))
    .filter((s): s is Insights["subscriptions"][number] => Boolean(s.name && s.text))
    .slice(0, 4);
  const budgetRisks = list(raw.budgetRisks)
    .map((b) => ({
      category: category(b.category),
      level: b.level === "watch" || b.level === "over" ? b.level : null,
      text: text(b.text),
    }))
    .filter((b): b is Insights["budgetRisks"][number] => Boolean(b.category && b.level && b.text))
    .slice(0, 3);
  const tips = list(raw.tips)
    .map((t) => ({ title: cleanProse(t.title, TITLE_MAX), text: text(t.text), category: category(t.category) }))
    .filter((t) => t.title && t.text)
    .slice(0, 5);
  if (tips.length < 1) return { ok: false, error: "No tips" };

  return {
    ok: true,
    value: { headline, summary: cleanProse(raw.summary, SUMMARY_MAX), changes, unusual, subscriptions, budgetRisks, tips },
  };
}

/** Validates an answer to "Ask about my spending". */
export function validateAskAnswer(raw: unknown, payload: InsightPayload): Validated<AskAnswer> {
  if (!isObject(raw)) return { ok: false, error: "Not an object" };
  const answer = cleanProse(raw.answer, ASK_ANSWER_MAX);
  if (!answer) return { ok: false, error: "Missing answer" };
  const category = lookup(payload.categories.map((c) => c.name));
  const categories = [
    ...new Set((Array.isArray(raw.categories) ? raw.categories : []).map(category).filter((c): c is string => c !== null)),
  ].slice(0, 3);
  return { ok: true, value: { answer, categories } };
}
