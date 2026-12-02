import { REVOLUT_COLUMNS } from "@money/core/revolut-csv";

export type FileType = "revolut_csv" | "csv" | "text" | "pdf" | "png" | "jpeg" | "webp" | "gif";

export const FILE_TYPE_COPY = {
  unsupported: "This file type isn't supported. Upload a CSV, PDF or a photo (JPG or PNG).",
} as const;

export type Detected = { ok: true; type: FileType; text?: string; warnings?: string[] } | { ok: false; error: string };

/**
 * A PDF's page count from its raw bytes: the page tree's /Count (the root holds the
 * total) or the number of /Type /Page objects, whichever is larger. 0 when neither is
 * readable, e.g. when the objects sit in compressed object streams.
 */
export function pdfPageCount(latin1: string): number {
  const objects = latin1.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
  let tree = 0;
  for (const m of latin1.matchAll(/\/Type\s*\/Pages(?![a-zA-Z])/g)) {
    const around = latin1.slice(Math.max(0, m.index - 400), m.index + 400);
    for (const c of around.matchAll(/\/Count\s+(\d+)/g)) tree = Math.max(tree, Number(c[1]));
  }
  return Math.max(objects, tree);
}

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((x, i) => b[offset + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** The first CSV record's fields (enough to recognise a header; quotes removed). */
function headerFields(text: string): string[] {
  const first = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
  return first.split(",").map((f) => f.trim().replace(/^"|"$/g, "").trim());
}

/**
 * Detects a file's type from its bytes, never from its name or the client's MIME type.
 * Text files are decoded; Revolut statements are recognised by their header.
 */
export function detectFileType(bytes: Uint8Array): Detected {
  if (startsWith(bytes, ascii("%PDF-"))) return { ok: true, type: "pdf" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return { ok: true, type: "png" };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { ok: true, type: "jpeg" };
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return { ok: true, type: "webp" };
  if (startsWith(bytes, ascii("GIF8"))) return { ok: true, type: "gif" };

  if (bytes.length === 0 || bytes.includes(0)) return { ok: false, error: FILE_TYPE_COPY.unsupported };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: FILE_TYPE_COPY.unsupported };
  }
  const header = headerFields(text);
  if (REVOLUT_COLUMNS.every((c) => header.includes(c))) return { ok: true, type: "revolut_csv", text };
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const delimited = lines.slice(0, 5).filter((l) => /[,;\t]/.test(l)).length >= 2;
  return { ok: true, type: delimited ? "csv" : "text", text };
}

/** Extension the model's temp file gets (from the detected type, never the user's name). */
export function extensionOf(type: FileType): string {
  return type === "jpeg" ? "jpg" : type === "revolut_csv" || type === "csv" ? "csv" : type === "text" ? "txt" : type;
}

export function isBinary(type: FileType): boolean {
  return type === "pdf" || type === "png" || type === "jpeg" || type === "webp" || type === "gif";
}
