import { cleanText } from "./ai-text";
import { isKnownCurrency } from "./currency";
import { isValidIsoDate } from "./dates";
import { decimalToMinor } from "./money";

/**
 * Smart import: the JSON a model returns when it reads a statement, and the validator
 * that turns that untrusted JSON into rows the server may show for review.
 */

export const AI_MAX_ROWS = 500;
export const DESCRIPTION_MAX = 200;
export const MERCHANT_MAX = 60;
export const WARNING_MAX = 160;
export const MAX_WARNINGS = 5;
/** Keeps amounts well inside the int4 amount_minor column. */
export const MAX_ABS_MINOR = 1_000_000_000;
export const EARLIEST_DATE = "1990-01-01";

export const DOCUMENT_KINDS = ["bank_statement", "card_statement", "receipt", "screenshot", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

const nullableString = { type: ["string", "null"] };

/** What the model is asked to return (also sent to the CLI as --json-schema). */
export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["document", "transactions", "warnings"],
  properties: {
    document: {
      type: "object",
      additionalProperties: false,
      required: ["kind", "institution", "accountLabel", "currency", "periodFrom", "periodTo"],
      properties: {
        kind: { type: "string", enum: [...DOCUMENT_KINDS] },
        institution: nullableString,
        accountLabel: nullableString,
        currency: nullableString,
        periodFrom: nullableString,
        periodTo: nullableString,
      },
    },
    transactions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "amount", "currency", "description", "merchant", "category", "isTransfer", "pending", "confidence"],
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          amount: { type: "string", description: "Decimal string, negative for money out" },
          currency: { type: "string", description: "ISO-4217 code" },
          description: { type: "string" },
          merchant: nullableString,
          category: nullableString,
          isTransfer: { type: "boolean" },
          pending: { type: "boolean" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
        },
      },
    },
    warnings: { type: "array", items: { type: "string" } },
  },
} as const;

export interface ExtractedDocument {
  kind: DocumentKind;
  institution: string | null;
  accountLabel: string | null;
  currency: string | null;
  periodFrom: string | null;
  periodTo: string | null;
}

export interface ExtractedRow {
  date: string;
  amountMinor: number;
  currency: string;
  description: string;
  merchant: string | null;
  /** Canonical category name from the allowed list, or null. */
  category: string | null;
  isTransfer: boolean;
  confidence: number;
}

export interface ValidExtraction {
  document: ExtractedDocument;
  rows: ExtractedRow[];
  /** Rows dropped by validation, plus pending rows; shown as "N skipped". */
  skipped: number;
  warnings: string[];
}

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "•••1234": the last 4 digits of whatever was matched. */
function maskDigits(match: string): string {
  const digits = match.replace(/\D/g, "");
  return `•••${digits.slice(-4)}`;
}

/**
 * Masks anything that looks like a full account or card number: an IBAN-shaped string,
 * and any run of digits (spaces or dashes allowed between them) with 5 or more digits.
 */
export function maskAccountNumbers(s: string): string {
  return s
    .replace(/[A-Z]{2}\d{2}[A-Z0-9 ]{10,}/g, (m) => `${maskDigits(m)} `)
    .replace(/\d[\d -]*\d/g, (m) => (m.replace(/\D/g, "").length >= 5 ? maskDigits(m) : m))
    .replace(/\s+/g, " ")
    .trim();
}

function nullableClean(v: unknown, max: number): string | null {
  return cleanText(v, max) || null;
}

function validateDocument(raw: unknown): ExtractedDocument {
  const d = isObject(raw) ? raw : {};
  const currency = typeof d.currency === "string" ? d.currency.trim().toUpperCase() : null;
  const label = nullableClean(d.accountLabel, 120);
  return {
    kind: DOCUMENT_KINDS.includes(d.kind as DocumentKind) ? (d.kind as DocumentKind) : "other",
    institution: nullableClean(d.institution, MERCHANT_MAX),
    accountLabel: label ? cleanText(maskAccountNumbers(label), MERCHANT_MAX) || null : null,
    currency: currency && isKnownCurrency(currency) ? currency : null,
    periodFrom: isValidIsoDate(d.periodFrom) ? d.periodFrom : null,
    periodTo: isValidIsoDate(d.periodTo) ? d.periodTo : null,
  };
}

/** The amount as minor units, or null when it is not a plain decimal, zero or too large. */
function amountOf(v: unknown, currency: string): number | null {
  let s: string;
  if (typeof v === "string") s = v;
  else if (typeof v === "number" && Number.isFinite(v)) s = String(v);
  else return null;
  const minor = decimalToMinor(s, currency);
  if (minor === null || minor === 0 || Math.abs(minor) > MAX_ABS_MINOR) return null;
  return minor;
}

function validateRow(
  raw: unknown,
  opts: { categories: Map<string, string>; minDate: string; maxDate: string },
): ExtractedRow | null {
  if (!isObject(raw)) return null;
  if (raw.pending === true) return null;
  const currency = typeof raw.currency === "string" ? raw.currency.trim().toUpperCase() : "";
  if (!isKnownCurrency(currency)) return null;
  const amountMinor = amountOf(raw.amount, currency);
  if (amountMinor === null) return null;
  if (!isValidIsoDate(raw.date) || raw.date < opts.minDate || raw.date > opts.maxDate) return null;
  const merchant = nullableClean(raw.merchant, MERCHANT_MAX);
  const description = cleanText(raw.description, DESCRIPTION_MAX) || cleanText(merchant, DESCRIPTION_MAX);
  if (!description) return null;
  const category =
    typeof raw.category === "string" ? (opts.categories.get(raw.category.trim().toLowerCase()) ?? null) : null;
  const confidence =
    typeof raw.confidence === "number" && Number.isFinite(raw.confidence) ? Math.min(1, Math.max(0, raw.confidence)) : 0.5;
  return {
    date: raw.date,
    amountMinor,
    currency,
    description,
    merchant,
    category,
    isTransfer: raw.isTransfer === true,
    confidence,
  };
}

/**
 * Validates and clamps a model's extraction. Bad rows are dropped and counted; the
 * model can never invent a category, a far-future date or an out-of-range amount.
 */
export function validateExtraction(
  raw: unknown,
  opts: { categories: readonly string[]; today: string; maxRows?: number },
): Validated<ValidExtraction> {
  if (!isObject(raw) || !Array.isArray(raw.transactions)) return { ok: false, error: "The file could not be read" };
  const maxRows = opts.maxRows ?? AI_MAX_ROWS;
  const categories = new Map(opts.categories.map((c) => [c.trim().toLowerCase(), c]));
  const bounds = { categories, minDate: EARLIEST_DATE, maxDate: addDays(opts.today, 1) };

  const warnings: string[] = [];
  let source = raw.transactions as unknown[];
  if (source.length > maxRows) {
    source = source.slice(0, maxRows);
    warnings.push(`Only the first ${maxRows} rows were read`);
  }
  const rows: ExtractedRow[] = [];
  let skipped = 0;
  for (const r of source) {
    const row = validateRow(r, bounds);
    if (row) rows.push(row);
    else skipped++;
  }
  if (Array.isArray(raw.warnings)) {
    for (const w of raw.warnings) {
      const text = cleanText(w, WARNING_MAX);
      if (text) warnings.push(text);
    }
  }
  return {
    ok: true,
    value: { document: validateDocument(raw.document), rows, skipped, warnings: warnings.slice(0, MAX_WARNINGS) },
  };
}
