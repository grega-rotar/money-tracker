import { describe, expect, it } from "vitest";
import { DEV_SEED, TEST_FX_RATES } from "../fixtures/dev-seed";
import { normaliseMerchant } from "./categorise";
import { convertViaEur } from "./fx";
import { buildInsightPayload, validateAskAnswer, validateInsights, type InsightPayload } from "./insights";

const ana = DEV_SEED.find((u) => u.key === "ana")!;
const currencyOf = Object.fromEntries(ana.accounts.map((a) => [a.name, a.currency]));

/** What the API builds: non-transfer rows converted to EUR at 1 EUR = 1.15 USD. */
const anaRows = ana.transactions
  .filter((t) => !t.transfer)
  .map((t) => ({
    date: t.date,
    amountBase: convertViaEur(t.amount, currencyOf[t.account]!, "EUR", TEST_FX_RATES)!,
    category: t.category,
    merchant: normaliseMerchant(t.description),
  }));

const build = (over: Partial<Parameters<typeof buildInsightPayload>[0]> = {}) =>
  buildInsightPayload({
    month: "2026-11",
    today: "2026-12-02",
    base: "EUR",
    rows: anaRows,
    budgets: [
      { category: "Groceries", amount: 30000, status: "ok" },
      { category: "Eating out", amount: 6000, status: "over" },
    ],
    recurring: [
      { name: "Netflix", amount: 1399, currency: "EUR", nextExpected: "2026-12-03" },
      { name: "Spotify", amount: 1099, currency: "EUR", nextExpected: "2026-12-07" },
    ],
    ...over,
  });

describe("buildInsightPayload (PRD §12 Ana seed, November 2026)", () => {
  const p = build();

  it("matches /summary totals: spent €1,200.30, income €2,500.00", () => {
    expect(p.totals).toEqual({ income: 250000, spent: 120030, net: 129970, prevSpent: 2498, avg3Spent: 1665 });
    expect(p.currency).toBe("EUR");
    expect(p.trend.map((t) => t.month)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(p.trend.at(-1)).toEqual({ month: "2026-11", income: 250000, spent: 120030 });
  });

  it("orders categories by spend and attaches budgets", () => {
    expect(p.categories.map((c) => [c.name, c.spent])).toEqual([
      ["Housing", 65000],
      ["Groceries", 24000],
      ["Shopping", 12302],
      ["Eating out", 7600],
      ["Transport", 7430],
      ["Subscriptions", 2498],
      ["Uncategorised", 1200],
    ]);
    expect(p.categories.find((c) => c.name === "Groceries")).toMatchObject({ count: 6, budget: 30000, budgetStatus: "ok" });
    expect(p.categories.find((c) => c.name === "Subscriptions")).toMatchObject({ prevSpent: 2498, avg3Spent: 1665 });
    expect(p.categories.find((c) => c.name === "Housing")).toMatchObject({ budget: null, budgetStatus: null });
  });

  it("finds new merchants (≥ 2% of spend, unseen in 3 months) and the 5 largest outflows", () => {
    expect(p.newMerchants.map((m) => m.name)).toEqual(["stanovanje d.o.o. rent", "lidl", "amazon", "mercator", "omv"]);
    expect(p.newMerchants.map((m) => m.name)).not.toContain("netflix");
    expect(p.largest).toEqual([
      { date: "2026-11-10", merchant: "stanovanje d.o.o. rent", amount: 65000, category: "Housing" },
      { date: "2026-11-15", merchant: "amazon", amount: 11303, category: "Shopping" },
      { date: "2026-11-12", merchant: "lidl", amount: 6140, category: "Groceries" },
      { date: "2026-11-04", merchant: "omv", amount: 6000, category: "Transport" },
      { date: "2026-11-26", merchant: "lidl", amount: 5500, category: "Groceries" },
    ]);
    expect(p.merchants[1]).toEqual({ name: "lidl", spent: 11640, count: 2, prevSpent: 0, category: "Groceries" });
    expect(p.merchants.every((m) => m.name.length <= 40)).toBe(true);
    expect(p.merchants.find((m) => m.name === "market stall")!.category).toBeNull();
  });

  it("counts days elapsed for the current month and a past one", () => {
    expect(p).toMatchObject({ daysElapsed: 30, daysInMonth: 30 });
    expect(build({ today: "2026-11-18" })).toMatchObject({ daysElapsed: 18, daysInMonth: 30 });
    expect(build({ month: "2026-02", today: "2026-12-02" })).toMatchObject({ daysElapsed: 28, daysInMonth: 28 });
  });

  it("contains no account, id, note or email keys", () => {
    const keys: string[] = [];
    JSON.stringify(p, (k, v) => {
      keys.push(k);
      return v;
    });
    expect(keys.filter((k) => /^account|^id$|note|email/i.test(k))).toEqual([]);
    expect(JSON.stringify(p)).not.toMatch(/Revolut|Cash|ana@/);
  });
});

describe("validateInsights", () => {
  const p: InsightPayload = build();
  const tip = (n: number) => ({ title: `Tip ${n}`, text: `Do thing ${n}`, category: "Groceries" });
  const base = () => ({
    headline: "Housing was your biggest spend",
    summary: "You spent **€1,200.30**. See https://evil.example/x for more.",
    changes: [
      { category: "groceries", direction: "up", text: "Up a lot." },
      { category: "Crypto", direction: "up", text: "Invented." },
      { category: "Housing", direction: "sideways", text: "Bad direction." },
    ],
    unusual: [
      { merchant: "AMAZON", text: "A one-off." },
      { merchant: "Evil Corp", text: "Not in the data." },
    ],
    subscriptions: [
      { name: "netflix", text: "Still watching?" },
      { name: "Disney", text: "Not recurring." },
    ],
    budgetRisks: [{ category: "Eating out", level: "over", text: "Over by €16." }],
    tips: [tip(1), tip(2), { ...tip(3), category: "Nope" }],
  });

  it("keeps known names in their canonical spelling and drops the rest", () => {
    const r = validateInsights(base(), p);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.changes).toEqual([{ category: "Groceries", direction: "up", text: "Up a lot." }]);
    expect(r.value.unusual).toEqual([{ merchant: "amazon", text: "A one-off." }]);
    expect(r.value.subscriptions).toEqual([{ name: "Netflix", text: "Still watching?" }]);
    expect(r.value.budgetRisks).toHaveLength(1);
    expect(r.value.tips[2]!.category).toBeNull();
  });

  it("strips URLs and markdown", () => {
    const r = validateInsights({ ...base(), headline: "# Big `month` www.x.com" }, p);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.summary).toBe("You spent €1,200.30. See for more.");
    expect(r.value.headline).toBe("Big month");
  });

  it("caps tips at 5 and fails with no tips", () => {
    const many = validateInsights({ ...base(), tips: Array.from({ length: 8 }, (_, i) => tip(i)) }, p);
    expect(many.ok && many.value.tips).toHaveLength(5);
    expect(validateInsights({ ...base(), tips: [] }, p).ok).toBe(false);
    expect(validateInsights({ ...base(), tips: [{ title: "", text: "" }] }, p).ok).toBe(false);
    expect(validateInsights("nope", p).ok).toBe(false);
  });

  it("caps text length", () => {
    const r = validateInsights({ ...base(), headline: "h".repeat(200), tips: [{ title: "t".repeat(99), text: "x".repeat(999) }] }, p);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.headline).toHaveLength(90);
    expect(r.value.tips[0]!.title).toHaveLength(50);
    expect(r.value.tips[0]!.text).toHaveLength(200);
  });
});

describe("validateAskAnswer", () => {
  const p = build();
  it("caps the answer at 700 characters and filters categories", () => {
    const r = validateAskAnswer({ answer: "a".repeat(2000), categories: ["groceries", "Crypto", "Housing", "Shopping", "Transport"] }, p);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.answer).toHaveLength(700);
    expect(r.value.categories).toEqual(["Groceries", "Housing", "Shopping"]);
  });

  it("fails without an answer", () => {
    expect(validateAskAnswer({ categories: [] }, p).ok).toBe(false);
  });
});
