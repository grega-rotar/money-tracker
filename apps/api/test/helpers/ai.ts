import { expect } from "vitest";
import type { TestApp } from "./app";
import { jsonRequest } from "./seeded";

export const enc = (s: string) => new TextEncoder().encode(s);

/** POST /api/imports/smart as multipart. */
export function uploadSmart(
  app: TestApp,
  cookie: string,
  content: string | Uint8Array,
  opts: { name?: string; accountId?: string } = {},
) {
  const form = new FormData();
  if (opts.accountId) form.append("accountId", opts.accountId);
  const bytes = typeof content === "string" ? enc(content) : content;
  form.append("file", new Blob([bytes as BlobPart]), opts.name ?? "statement.csv");
  return app.request("/api/imports/smart", { method: "POST", headers: { cookie }, body: form });
}

/** Polls GET until the predicate holds (default: the draft left "processing"). */
export async function pollJson(
  app: TestApp,
  cookie: string,
  path: string,
  done: (body: Record<string, unknown>, status: number) => boolean,
  timeoutMs = 10_000,
) {
  const start = Date.now();
  for (;;) {
    const res = await jsonRequest(app, "GET", path, cookie);
    const body = (await res.json()) as Record<string, unknown>;
    if (done(body, res.status)) return { status: res.status, body };
    if (Date.now() - start > timeoutMs) throw new Error(`timed out polling ${path}: ${JSON.stringify(body)}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** Uploads and waits for the draft to finish; returns the draft JSON. */
export async function uploadAndWait(app: TestApp, cookie: string, content: string | Uint8Array, opts: { name?: string; accountId?: string } = {}) {
  const res = await uploadSmart(app, cookie, content, opts);
  expect(res.status).toBe(202);
  const { id } = (await res.json()) as { id: string };
  const { body } = await pollJson(app, cookie, `/api/imports/smart/${id}`, (b) => b.status !== "processing");
  return body as unknown as DraftJson;
}

export interface DraftRowJson {
  i: number;
  date: string;
  amount: number;
  currency: string;
  description: string;
  merchant: string | null;
  accountId: string | null;
  categoryId: string | null;
  categorySource: string | null;
  confidence: number;
  isTransfer: boolean;
  transferMatchId: string | null;
  duplicate: "exact" | "likely" | null;
  duplicateOfId: string | null;
  include: boolean;
}

export interface DraftJson {
  id: string;
  status: string;
  filename: string;
  fileType: string;
  document: Record<string, unknown> | null;
  rows: DraftRowJson[] | null;
  skipped: number;
  warnings: string[];
  error: string | null;
  errorCode: string | null;
  result: { imported: number; duplicates: number; skipped: number } | null;
}
