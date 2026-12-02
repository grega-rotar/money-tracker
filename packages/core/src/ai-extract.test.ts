import { describe, expect, it } from "vitest";
import { EXTRACTION_JSON_SCHEMA, maskAccountNumbers, validateExtraction } from "./ai-extract";

const CATEGORIES = ["Groceries", "Eating out", "Transport"];
const TODAY = "2026-12-02";
const opts = { categories: CATEGORIES, today: TODAY };

const row = (over: Record<string, unknown> = {}) => ({
  date: "2026-11-03",
  amount: "-23.40",
  currency: "EUR",
  description: "LIDL SLOVENIJA 1234",
  merchant: "Lidl",
  category: "Groceries",
  isTransfer: false,
  pending: false,
  confidence: 0.92,
  ...over,
});

const sample = () => ({
  document: {
    kind: "bank_statement",
    institution: "Revolut",
    accountLabel: "Revolut EUR",
    currency: "EUR",
    periodFrom: "2026-11-01",
    periodTo: "2026-11-30",
  },
  transactions: [row(), row({ date: "2026-11-04", amount: "2500.00", description: "Salary", merchant: null, category: null })],
  warnings: [],
});

function validate(raw: unknown, o: Partial<typeof opts> & { maxRows?: number } = {}) {
  const r = validateExtraction(raw, { ...opts, ...o });
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

describe("validateExtraction", () => {
  it("accepts a valid sample", () => {
    const v = validate(sample());
    expect(v.skipped).toBe(0);
    expect(v.warnings).toEqual([]);
    expect(v.document).toEqual(sample().document);
    expect(v.rows).toEqual([
      {
        date: "2026-11-03",
        amountMinor: -2340,
        currency: "EUR",
        description: "LIDL SLOVENIJA 1234",
        merchant: "Lidl",
        category: "Groceries",
        isTransfer: false,
        confidence: 0.92,
      },
      {
        date: "2026-11-04",
        amountMinor: 250000,
        currency: "EUR",
        description: "Salary",
        merchant: null,
        category: null,
        isTransfer: false,
        confidence: 0.92,
      },
    ]);
  });

  it.each([
    ["an unknown currency", { currency: "XYZ" }],
    ["a malformed currency", { currency: 12 }],
    ["a bad amount", { amount: "12,50" }],
    ["an exponent amount", { amount: "1e3" }],
    ["too many decimals", { amount: "1.234" }],
    ["a zero amount", { amount: "0.00" }],
    ["an out-of-range amount", { amount: "-10000000.01" }],
    ["a future date", { date: "2026-12-04" }],
    ["a 1989 date", { date: "1989-12-31" }],
    ["an invalid date", { date: "2026-02-30" }],
    ["a pending row", { pending: true }],
    ["an empty description and merchant", { description: "  ", merchant: null }],
  ])("drops a row with %s and counts it as skipped", (_name, over) => {
    const v = validate({ transactions: [row(), row(over)] });
    expect(v.rows).toHaveLength(1);
    expect(v.skipped).toBe(1);
  });

  it("accepts tomorrow (time zones) and numeric amounts", () => {
    const v = validate({ transactions: [row({ date: "2026-12-03", amount: -42.5 })] });
    expect(v.rows[0]).toMatchObject({ date: "2026-12-03", amountMinor: -4250 });
  });

  it("drops rows that are not objects", () => {
    expect(validate({ transactions: ["x", null, 3, row()] })).toMatchObject({ skipped: 3 });
  });

  it("falls back to the merchant when the description is empty", () => {
    expect(validate({ transactions: [row({ description: "" })] }).rows[0]!.description).toBe("Lidl");
  });

  it("maps categories case-insensitively and never invents one", () => {
    const v = validate({ transactions: [row({ category: "groceries" }), row({ category: "Crypto" }), row({ category: 7 })] });
    expect(v.rows.map((r) => r.category)).toEqual(["Groceries", null, null]);
  });

  it("clamps confidence to 0..1 and defaults it to 0.5", () => {
    const v = validate({
      transactions: [row({ confidence: 7 }), row({ confidence: -1 }), row({ confidence: "high" }), row({ confidence: undefined })],
    });
    expect(v.rows.map((r) => r.confidence)).toEqual([1, 0, 0.5, 0.5]);
  });

  it("treats only true as a transfer", () => {
    const v = validate({ transactions: [row({ isTransfer: true }), row({ isTransfer: "yes" })] });
    expect(v.rows.map((r) => r.isTransfer)).toEqual([true, false]);
  });

  it("keeps the first maxRows rows and adds a warning", () => {
    const v = validate({ transactions: Array.from({ length: 600 }, () => row()), warnings: ["Page 3 was unreadable"] });
    expect(v.rows).toHaveLength(500);
    expect(v.warnings).toEqual(["Only the first 500 rows were read", "Page 3 was unreadable"]);
    expect(validate({ transactions: [row(), row(), row()] }, { maxRows: 2 }).rows).toHaveLength(2);
  });

  it("strips control and bidi characters and cuts long text", () => {
    const v = validate({
      transactions: [row({ description: "Evil‮gnp.exe\u0007\n  shop " + "x".repeat(500), merchant: "M⁦erchant" })],
      warnings: Array.from({ length: 9 }, (_, i) => `w${i} ${"y".repeat(300)}`),
    });
    const r = v.rows[0]!;
    expect(r.description.startsWith("Evilgnp.exe shop x")).toBe(true);
    expect(Array.from(r.description)).toHaveLength(200);
    expect(r.merchant).toBe("Merchant");
    expect(v.warnings).toHaveLength(5);
    expect(v.warnings.every((w) => w.length <= 160)).toBe(true);
  });

  it("masks IBANs and long numbers in the account label", () => {
    const iban = validate({ ...sample(), document: { ...sample().document, accountLabel: "Account SI56 1910 0000 0123 438" } });
    expect(iban.document.accountLabel).toBe("Account •••3438");
    const card = validate({ ...sample(), document: { ...sample().document, accountLabel: "Card 4111 1111 1111 1234" } });
    expect(card.document.accountLabel).toBe("Card •••1234");
    expect(maskAccountNumbers("acct 123456789")).toBe("acct •••6789");
    expect(maskAccountNumbers("card ending 1234")).toBe("card ending 1234");
  });

  it("fills a missing document with nulls and nulls bad document values", () => {
    expect(validate({ transactions: [] }).document).toEqual({
      kind: "other",
      institution: null,
      accountLabel: null,
      currency: null,
      periodFrom: null,
      periodTo: null,
    });
    const v = validate({ transactions: [], document: { kind: "receipt", currency: "zzz", periodFrom: "2026-13-01" } });
    expect(v.document).toMatchObject({ kind: "receipt", currency: null, periodFrom: null });
  });

  it("rejects a non-object or a missing transactions array", () => {
    for (const raw of [null, "text", [], { document: {} }, { transactions: "x" }]) {
      expect(validateExtraction(raw, opts)).toEqual({ ok: false, error: "The file could not be read" });
    }
  });

  it("has a JSON Schema whose required keys match what the validator reads", () => {
    const s = EXTRACTION_JSON_SCHEMA;
    expect([...s.required].sort()).toEqual(Object.keys(sample()).sort());
    expect([...s.properties.document.required].sort()).toEqual(Object.keys(sample().document).sort());
    expect([...s.properties.transactions.items.required].sort()).toEqual(Object.keys(row()).sort());
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
