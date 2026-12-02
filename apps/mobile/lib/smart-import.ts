import type { Account, SmartImportEdit, SmartImportRow } from "./types";

export const MAX_FILE_MB = 100;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
export const FILE_TOO_BIG = `This file is too big. The limit is ${MAX_FILE_MB} MB.`;
export const FILE_NOT_SUPPORTED = "This file type isn't supported. Use CSV, PDF, JPG or PNG.";

/** MIME types the picker offers. The server decides by the bytes, not by these. */
export const PICKER_TYPES = [
  "text/csv",
  "text/comma-separated-values",
  "application/vnd.ms-excel",
  "text/plain",
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const OK_EXT = /\.(csv|txt|pdf|jpe?g|png)$/i;
const OK_MIME = /^(text\/|application\/pdf|application\/vnd\.ms-excel|image\/(jpeg|png))/i;

/** A picked file, from the document picker, the image picker or a web drop. */
export interface PickedFile {
  name: string;
  size?: number | null;
  mimeType?: string | null;
  uri?: string;
  /** Web only: the browser File. */
  file?: Blob;
}

/** Client-side check before uploading. Returns the error copy, or null when it looks fine. */
export function checkFile(f: PickedFile): string | null {
  if (f.size != null && f.size > MAX_FILE_BYTES) return FILE_TOO_BIG;
  if (OK_EXT.test(f.name)) return null;
  if (f.mimeType && OK_MIME.test(f.mimeType)) return null;
  return FILE_NOT_SUPPORTED;
}

export type Confidence = "high" | "medium" | "low";

/** The model's 0..1 confidence in plain buckets. Below 0.6 the user should check it. */
export function confidenceOf(value: number): Confidence {
  return value >= 0.85 ? "high" : value >= 0.6 ? "medium" : "low";
}

/** A draft row as the review screen holds it: the server's row plus local edits. */
export interface ReviewRow extends SmartImportRow {
  edited: boolean;
  learn: boolean;
}

export function toReviewRows(rows: SmartImportRow[]): ReviewRow[] {
  return rows.map((r) => ({ ...r, edited: false, learn: false }));
}

/** Rows that deserve a second look: unsure, uncategorised (not transfers) or without an account. */
export function needsCheck(r: ReviewRow): boolean {
  if (r.duplicate) return false;
  return (!r.edited && confidenceOf(r.confidence) !== "high") || (!r.isTransfer && !r.categoryId) || !r.accountId;
}

export function merchantKey(r: Pick<SmartImportRow, "merchant" | "description">): string {
  return (r.merchant || r.description).trim().toLowerCase();
}

/** The account most rows were matched to (null when none). */
export function detectedAccountId(rows: SmartImportRow[]): string | null {
  const counts = new Map<string, number>();
  for (const r of rows) if (r.accountId) counts.set(r.accountId, (counts.get(r.accountId) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Sets the account on every row in that account's currency. */
export function applyAccount(rows: ReviewRow[], account: Account): ReviewRow[] {
  return rows.map((r) => (r.currency === account.currency ? { ...r, accountId: account.id } : r));
}

/**
 * The commit body: every row's include flag, plus only the fields the user changed
 * (the server keeps the draft's values for the rest).
 */
export function commitEdits(original: SmartImportRow[], rows: ReviewRow[]): SmartImportEdit[] {
  const byI = new Map(original.map((r) => [r.i, r]));
  return rows.map((r) => {
    const o = byI.get(r.i);
    const edit: SmartImportEdit = { i: r.i, include: r.include };
    if (!o) return edit;
    if (r.accountId && r.accountId !== o.accountId) edit.accountId = r.accountId;
    if (r.date !== o.date) edit.date = r.date;
    if (r.amount !== o.amount) edit.amount = r.amount;
    if (r.description !== o.description) edit.description = r.description;
    if (r.categoryId !== o.categoryId) edit.categoryId = r.categoryId;
    if (r.isTransfer !== o.isTransfer) edit.isTransfer = r.isTransfer;
    if (r.learn && r.categoryId) edit.learn = true;
    return edit;
  });
}

/** The month most included rows fall in, for "See transactions". */
export function mainMonth(rows: SmartImportRow[]): string | null {
  const counts = new Map<string, number>();
  for (const r of rows) if (r.include) counts.set(r.date.slice(0, 7), (counts.get(r.date.slice(0, 7)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
}

/** A file handed from another screen (the Revolut quick import) to Smart import. */
let handoff: { file: PickedFile; accountId: string | null } | null = null;

export function handOffToSmartImport(file: PickedFile, accountId: string | null) {
  handoff = { file, accountId };
}

/** The handed-off file, once. */
export function takeHandoff() {
  const h = handoff;
  handoff = null;
  return h;
}
