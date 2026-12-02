import { createHash } from "node:crypto";
import { normaliseMerchant } from "./categorise";
import { currencyDigits } from "./money";

/**
 * Revolut statement export (2026 format):
 * Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
 * Server-only (uses node:crypto); import it as "@money/core/revolut-csv".
 */
export const REVOLUT_COLUMNS = ["Type", "Completed Date", "Description", "Amount", "Fee", "Currency", "State"] as const;

export class RevolutCsvError extends Error {
  override name = "RevolutCsvError";
}

export interface RevolutRow {
  type: string;
  /** Date part of "Completed Date" (local time, no zone); "" for pending rows. */
  completedDate: string;
  description: string;
  /** Amount with the fee folded into the outflow, in minor units. */
  amountMinor: number;
  feeMinor: number;
  currency: string;
  state: string;
  isTransfer: boolean;
}

/** RFC 4180 records: quoted fields may hold commas, quotes ("") and newlines. */
function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || record.length) {
    record.push(field);
    records.push(record);
  }
  return records.filter((r) => r.some((f) => f.trim() !== ""));
}

/** "-42.50" → -4250 for a 2-decimal currency, without floating point. */
function decimalToMinor(value: string, currency: string, column: string, line: number): number {
  const m = value.trim().match(/^([+-])?(\d+)(?:\.(\d+))?$/);
  const digits = currencyDigits(currency);
  if (!m || (m[3] ?? "").length > digits) throw new RevolutCsvError(`Invalid ${column} on line ${line}: ${value}`);
  const minor = Number(m[2]) * 10 ** digits + Number((m[3] ?? "").padEnd(digits, "0") || "0");
  return m[1] === "-" ? -minor : minor;
}

/** Parses every row of a Revolut CSV statement. Throws RevolutCsvError on bad input. */
export function parseRevolutCsv(text: string): RevolutRow[] {
  const [header, ...records] = parseRecords(text);
  if (!header) throw new RevolutCsvError("The file is empty");
  const index = new Map(header.map((h, i) => [h.trim(), i]));
  for (const col of REVOLUT_COLUMNS) {
    if (!index.has(col)) throw new RevolutCsvError(`Missing column: ${col}`);
  }
  const get = (r: string[], col: (typeof REVOLUT_COLUMNS)[number]) => (r[index.get(col)!] ?? "").trim();

  return records.map((r, i) => {
    const line = i + 2;
    const currency = get(r, "Currency").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new RevolutCsvError(`Invalid Currency on line ${line}: ${currency}`);
    const amount = decimalToMinor(get(r, "Amount"), currency, "Amount", line);
    const fee = get(r, "Fee") === "" ? 0 : decimalToMinor(get(r, "Fee"), currency, "Fee", line);
    const type = get(r, "Type");
    return {
      type,
      completedDate: get(r, "Completed Date").slice(0, 10),
      description: get(r, "Description"),
      amountMinor: amount - fee,
      feeMinor: fee,
      currency,
      state: get(r, "State"),
      isTransfer: type === "EXCHANGE",
    };
  });
}

/** Completed rows only; PENDING, REVERTED and other states are skipped. */
export function selectImportable(rows: RevolutRow[]): { rows: RevolutRow[]; skipped: number } {
  const keep = rows.filter((r) => r.state === "COMPLETED" && /^\d{4}-\d{2}-\d{2}$/.test(r.completedDate));
  return { rows: keep, skipped: rows.length - keep.length };
}

/** sha256(accountId|completedDate|amountMinor|normalisedDescription|n). */
export function dedupeKey(
  accountId: string,
  row: Pick<RevolutRow, "completedDate" | "amountMinor" | "description">,
  n: number,
): string {
  return createHash("sha256")
    .update(`${accountId}|${row.completedDate}|${row.amountMinor}|${normaliseMerchant(row.description)}|${n}`)
    .digest("hex");
}

/** Adds dedupe keys; `n` counts earlier identical rows in the same file. */
export function withDedupeKeys<R extends Pick<RevolutRow, "completedDate" | "amountMinor" | "description">>(
  accountId: string,
  rows: R[],
): (R & { dedupeKey: string })[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const identity = `${r.completedDate}|${r.amountMinor}|${normaliseMerchant(r.description)}`;
    const n = seen.get(identity) ?? 0;
    seen.set(identity, n + 1);
    return { ...r, dedupeKey: dedupeKey(accountId, r, n) };
  });
}
