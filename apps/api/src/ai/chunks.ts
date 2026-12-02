import { spawn } from "node:child_process";
import type { ExtractedDocument, ValidExtraction } from "@money/core";
import { PDFDocument } from "pdf-lib";

/** Text sent to the model in one run. Bigger files are split on line breaks. */
export const TEXT_CHUNK_BYTES = 40 * 1024;
/** Lines per run: keeps each reply well under the 500-row cap per run. */
export const TEXT_CHUNK_LINES = 300;
/** PDF pages read in one run. Longer PDFs are read range by range. */
export const PDF_PAGES_PER_RUN = 10;
const MAX_WARNINGS = 5;

export interface TextChunk {
  text: string;
  part: number;
  parts: number;
}

/**
 * Splits text into chunks of at most TEXT_CHUNK_BYTES and TEXT_CHUNK_LINES lines (a single
 * longer line stays whole).
 * For a CSV with a header line, it is repeated at the top of every chunk.
 */
export function textChunks(text: string, csv: boolean): TextChunk[] {
  const bytes = (s: string) => Buffer.byteLength(s, "utf8");
  const lines = text.split(/(?<=\n)/);
  if (bytes(text) <= TEXT_CHUNK_BYTES && lines.length <= TEXT_CHUNK_LINES) return [{ text, part: 1, parts: 1 }];
  // A header is the first non-empty line when it holds no digits (data rows have dates).
  const first = lines.find((l) => l.trim()) ?? "";
  const header = csv && !/\d/.test(first) ? first : "";
  const start = header ? lines.indexOf(header) + 1 : 0;
  const out: string[] = [];
  let current = header;
  let size = bytes(current);
  let count = 0;
  for (const line of lines.slice(start)) {
    const n = bytes(line);
    if ((size + n > TEXT_CHUNK_BYTES || count >= TEXT_CHUNK_LINES) && count > 0) {
      out.push(current);
      current = header;
      size = bytes(current);
      count = 0;
    }
    current += line;
    size += n;
    count++;
  }
  if (count > 0 && current.trim()) out.push(current);
  return out.map((t, i) => ({ text: t, part: i + 1, parts: out.length }));
}

/** Below this many non-space characters a PDF counts as scanned (pictures, no text layer). */
const MIN_PDF_TEXT = 200;
const PDFTOTEXT_TIMEOUT_MS = 60_000;

/**
 * The text layer of a PDF via poppler's `pdftotext -layout` (pages separated by form
 * feeds), or null when there is none, poppler is missing or it fails.
 */
export function pdfText(bytes: Uint8Array, bin = "pdftotext"): Promise<string | null> {
  return new Promise((resolve) => {
    let out = "";
    let done = false;
    const finish = (v: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(v);
    };
    const child = spawn(bin, ["-layout", "-enc", "UTF-8", "-", "-"], { stdio: ["pipe", "pipe", "ignore"] });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(null);
    }, PDFTOTEXT_TIMEOUT_MS);
    child.on("error", () => finish(null));
    child.stdout.on("data", (b: Buffer) => (out += b.toString("utf8")));
    child.stdin.on("error", () => undefined);
    child.on("close", (code) => finish(code === 0 && out.replace(/\s/g, "").length >= MIN_PDF_TEXT ? out : null));
    child.stdin.end(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  });
}

/**
 * Splits pdftotext output into parts on page boundaries (form feeds), so a transaction
 * is never cut in half. A page over the limits on its own is split on lines.
 */
export function pdfTextChunks(text: string): TextChunk[] {
  const bytes = (s: string) => Buffer.byteLength(s, "utf8");
  const lineCount = (s: string) => s.split("\n").length;
  const out: string[] = [];
  let current = "";
  for (const page of text.split("\f").filter((p) => p.trim())) {
    const joined = current ? `${current}\n${page}` : page;
    if (bytes(joined) <= TEXT_CHUNK_BYTES && lineCount(joined) <= TEXT_CHUNK_LINES) {
      current = joined;
      continue;
    }
    if (current) out.push(current);
    current = "";
    if (bytes(page) <= TEXT_CHUNK_BYTES && lineCount(page) <= TEXT_CHUNK_LINES) current = page;
    else out.push(...textChunks(page, false).map((c) => c.text));
  }
  if (current) out.push(current);
  return out.map((t, i) => ({ text: t, part: i + 1, parts: out.length }));
}

/** A PDF's page count, or null when it can't be parsed (e.g. encrypted). */
export async function pdfPages(bytes: Uint8Array): Promise<number | null> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

/** Page ranges of at most PDF_PAGES_PER_RUN pages covering 1..pages. */
export function pageRanges(pages: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (let from = 1; from <= pages; from += PDF_PAGES_PER_RUN) {
    out.push({ from, to: Math.min(pages, from + PDF_PAGES_PER_RUN - 1) });
  }
  return out;
}

/** Joins the runs' results: all rows in order, the document filled from the first run that knows each field. */
export function mergeExtractions(parts: ValidExtraction[]): ValidExtraction {
  if (parts.length === 1) return parts[0]!;
  const document = { ...parts[0]!.document } as ExtractedDocument;
  for (const p of parts.slice(1)) {
    const d = p.document;
    document.institution ??= d.institution;
    document.accountLabel ??= d.accountLabel;
    document.currency ??= d.currency;
    if (d.periodFrom && (!document.periodFrom || d.periodFrom < document.periodFrom)) document.periodFrom = d.periodFrom;
    if (d.periodTo && (!document.periodTo || d.periodTo > document.periodTo)) document.periodTo = d.periodTo;
  }
  return {
    document,
    rows: parts.flatMap((p) => p.rows),
    skipped: parts.reduce((n, p) => n + p.skipped, 0),
    warnings: [...new Set(parts.flatMap((p) => p.warnings))].slice(0, MAX_WARNINGS),
  };
}
