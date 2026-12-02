import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aiConfig } from "../src/ai/config";
import { detectFileType, FILE_TYPE_COPY } from "../src/ai/file-type";
import { MockAiProvider } from "../src/ai/mock";
import { PDFDocument } from "pdf-lib";
import type { ExtractInput } from "../src/ai/mock";
import { importDrafts, imports, merchantRules, transactions } from "../src/db/schema";
import { recoverAiJobs, runAiCleanup } from "../src/services/ai-usage";
import { createTestApp, createVerifiedUser, type TestApp } from "./helpers/app";
import { enc, uploadAndWait, uploadSmart, type DraftJson } from "./helpers/ai";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

const REVOLUT = readFileSync(new URL("../../../packages/core/fixtures/revolut-2026-11.csv", import.meta.url), "utf8");
const GENERIC = readFileSync(new URL("./fixtures/generic-bank.csv", import.meta.url), "utf8");
const PDF = enc("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF\n");

describe("Smart import", () => {
  let e: SeededEnv;
  let mock: MockAiProvider;
  let off: TestApp;
  let ana: string;
  const anaAcc = (name: string) => e.seeded.ana.accounts[name]!;
  const anaCat = (name: string) => e.seeded.ana.categories[name]!;
  const commit = (id: string, rows: unknown[] = [], cookie = ana, app: TestApp = e.app) =>
    jsonRequest(app, "POST", `/api/imports/smart/${id}/commit`, cookie, { rows });
  const row = (d: DraftJson, description: string) => d.rows!.find((r) => r.description === description)!;

  beforeAll(async () => {
    mock = new MockAiProvider();
    e = await startSeeded({ ai: { provider: mock, config: aiConfig() } });
    off = createTestApp(e.t.db).app;
    ana = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  describe("with AI off", () => {
    let cookie: string;
    let accountId: string;
    beforeAll(async () => {
      cookie = await createVerifiedUser(off, e.t.db, "smart-off@example.test");
      const acc = await jsonRequest(off, "POST", "/api/accounts", cookie, { name: "Revolut EUR", currency: "EUR", openingBalance: 0 });
      accountId = (await acc.json()).id;
    });

    it("answers a PDF with 503 AI_UNAVAILABLE", async () => {
      const res = await uploadSmart(off, cookie, PDF, { name: "statement.pdf" });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "Smart features are turned off on this server.", code: "AI_UNAVAILABLE" });
    });

    it("still reads a Revolut CSV on the fast path; dedupe works across both import routes", async () => {
      const res = await uploadSmart(off, cookie, REVOLUT, { name: "revolut-2026-11.csv" });
      expect(res.status).toBe(202);
      const { id, status } = await res.json();
      expect(status).toBe("ready");
      const draft: DraftJson = await (await jsonRequest(off, "GET", `/api/imports/smart/${id}`, cookie)).json();
      expect(draft).toMatchObject({ fileType: "revolut_csv", skipped: 2, error: null });
      expect(draft.rows).toHaveLength(6);
      expect(draft.rows!.every((r) => r.include && r.accountId === accountId && r.confidence === 1)).toBe(true);
      expect(row(draft, "Exchanged to USD")).toMatchObject({ isTransfer: true, categoryId: null });
      expect(row(draft, "Mercator").categorySource).toBe("rule");
      expect(mock.calls).toHaveLength(0);

      const committed = await commit(id, [], cookie, off);
      expect(committed.status).toBe(200);
      expect(await committed.json()).toEqual({ imported: 6, duplicates: 0, skipped: 2 });
      const rows = await e.t.db.select().from(transactions).where(eq(transactions.accountId, accountId));
      expect(rows).toHaveLength(6);
      expect(rows.every((r) => r.source === "csv")).toBe(true);

      const form = new FormData();
      form.append("accountId", accountId);
      form.append("file", new Blob([REVOLUT]), "revolut-2026-11.csv");
      const v1 = await off.request("/api/imports/revolut-csv", { method: "POST", headers: { cookie }, body: form });
      expect(await v1.json()).toEqual({ imported: 0, duplicates: 6, skipped: 2 });
    });

    it("reports itself off in /ai/status", async () => {
      const res = await jsonRequest(off, "GET", "/api/ai/status", cookie);
      expect(await res.json()).toMatchObject({ enabled: false, consented: false });
    });
  });

  describe("consent", () => {
    it("is required before a file goes to the model, then the draft is processed", async () => {
      const before = await uploadSmart(e.app, ana, PDF, { name: "s.pdf" });
      expect(before.status).toBe(403);
      expect(await before.json()).toEqual({ error: "Allow Claude to read your data first.", code: "AI_CONSENT_REQUIRED" });
      expect(await (await jsonRequest(e.app, "GET", "/api/ai/status", ana)).json()).toEqual({
        enabled: true,
        consented: false,
        limits: { importsPerDay: 20, asksPerDay: 30, refreshesPerDay: 10 },
      });

      const ok = await jsonRequest(e.app, "POST", "/api/ai/consent", ana);
      expect(await ok.json()).toEqual({ consented: true });

      const res = await uploadSmart(e.app, ana, PDF, { name: "s.pdf" });
      expect(res.status).toBe(202);
      expect((await res.json()).status).toBe("processing");
      const draft = await uploadAndWait(e.app, ana, PDF, { name: "receipt.pdf" });
      expect(draft.status).toBe("ready");
      expect(draft.rows![0]).toMatchObject({ amount: -2340, merchant: "Lidl", categoryId: anaCat("Groceries"), categorySource: "rule" });
      expect(mock.calls.at(-1)!.file?.name).toBe("statement.pdf");
    });
  });

  describe("a generic CSV", () => {
    let draft: DraftJson;
    beforeAll(async () => {
      draft = await uploadAndWait(e.app, ana, GENERIC, { name: "generic-bank.csv" });
    });

    it("suggests the account named like the institution, and categorises by rule first, then by the model", () => {
      expect(draft).toMatchObject({ status: "ready", fileType: "csv", skipped: 0 });
      expect(draft.rows).toHaveLength(5);
      expect(draft.rows!.every((r) => r.accountId === anaAcc("Revolut EUR"))).toBe(true);
      expect(row(draft, "LIDL LJUBLJANA 4411")).toMatchObject({ categoryId: anaCat("Groceries"), categorySource: "rule" });
      expect(row(draft, "Kino Dvor")).toMatchObject({ categoryId: anaCat("Entertainment"), categorySource: "ai", include: true });
      expect(row(draft, "Refund from friend")).toMatchObject({ categoryId: null, categorySource: null });
    });

    it("marks the seeded twin as an exact duplicate, excluded by default", () => {
      const twin = e.seeded.ana.transactions.find((t) => t.description === "Mercator" && t.date === "2026-11-02")!;
      expect(row(draft, "Mercator")).toMatchObject({ duplicate: "exact", duplicateOfId: twin.id, include: false });
    });

    it("commits with edits: user category, excluded row, learned rule; then refuses a second commit", async () => {
      const kino = row(draft, "Kino Dvor");
      const res = await commit(draft.id, [
        { i: kino.i, categoryId: anaCat("Shopping") },
        { i: row(draft, "Pekarna Osem").i, include: false },
        { i: row(draft, "Refund from friend").i, categoryId: anaCat("Income"), learn: true },
      ]);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ imported: 3, duplicates: 0, skipped: 2 });

      const inserted = await e.t.db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, e.seeded.ana.id), eq(transactions.source, "smart")));
      const by = (d: string) => inserted.find((t) => t.description === d);
      expect(by("Kino Dvor")).toMatchObject({ categoryId: anaCat("Shopping"), categorySource: "user", amountMinor: -3500 });
      expect(by("LIDL LJUBLJANA 4411")).toMatchObject({ categorySource: "rule" });
      expect(by("Refund from friend")).toMatchObject({ categoryId: anaCat("Income"), categorySource: "user" });
      expect(by("Pekarna Osem")).toBeUndefined();
      expect(inserted.every((t) => t.dedupeKey)).toBe(true);
      const rules = await e.t.db.select().from(merchantRules).where(eq(merchantRules.userId, e.seeded.ana.id));
      expect(rules).toContainEqual(expect.objectContaining({ pattern: "refund from friend", categoryId: anaCat("Income") }));
      const log = await e.t.db.select().from(imports).where(eq(imports.filename, "generic-bank.csv"));
      expect(log).toEqual([expect.objectContaining({ accountId: anaAcc("Revolut EUR"), imported: 3, duplicates: 0, skipped: 2 })]);

      const again = await commit(draft.id);
      expect(again.status).toBe(409);
      expect(await again.json()).toEqual({ error: "This file is already imported", code: "ALREADY_COMMITTED" });
      expect((await (await jsonRequest(e.app, "GET", `/api/imports/smart/${draft.id}`, ana)).json()).result).toEqual({
        imported: 3,
        duplicates: 0,
        skipped: 2,
      });
    });

    it("warns when the same file comes again", async () => {
      const again = await uploadAndWait(e.app, ana, GENERIC, { name: "generic-bank.csv" });
      expect(again.warnings[0]).toMatch(/^You imported this file on \d{1,2} [A-Z][a-z]{2} \d{4}\.$/);
      expect(row(again, "Kino Dvor")).toMatchObject({ duplicate: "exact", include: false });
    });
  });

  it("flags a likely duplicate: same amount, 2 days off, same merchant word", async () => {
    const d = await uploadAndWait(e.app, ana, "2026-11-16,-5.40,EUR,STARBUCKS LJUBLJANA\n2026-11-17,-1.00,EUR,Kiosk\n", {
      accountId: anaAcc("Revolut EUR"),
    });
    const starbucks = e.seeded.ana.transactions.find((t) => t.description === "Starbucks")!;
    expect(row(d, "STARBUCKS LJUBLJANA")).toMatchObject({ duplicate: "likely", duplicateOfId: starbucks.id, include: false });
    expect(row(d, "Kiosk")).toMatchObject({ duplicate: null, include: true });
  });

  it("matches a transfer leg in another own account and links it on commit", async () => {
    const wise = await (await jsonRequest(e.app, "POST", "/api/accounts", ana, { name: "Wise USD", currency: "USD", openingBalance: 50000 })).json();
    const leg = await (
      await jsonRequest(e.app, "POST", "/api/transactions", ana, { accountId: wise.id, date: "2026-11-20", amount: -10000, description: "To Revolut" })
    ).json();
    const d = await uploadAndWait(e.app, ana, "2026-11-21,100.00,USD,Top-up from Wise\n", { accountId: anaAcc("Revolut USD") });
    expect(d.rows![0]).toMatchObject({ accountId: anaAcc("Revolut USD"), transferMatchId: leg.id, isTransfer: true, categoryId: null });

    expect((await commit(d.id)).status).toBe(200);
    const [a] = await e.t.db.select().from(transactions).where(eq(transactions.id, leg.id));
    expect(a!.isTransfer).toBe(1);
    const [b] = await e.t.db.select().from(transactions).where(eq(transactions.id, a!.transferPairId!));
    expect(b).toMatchObject({ description: "Top-up from Wise", isTransfer: 1, transferPairId: leg.id, accountId: anaAcc("Revolut USD") });
  });

  it("rejects a USD row committed into a EUR account with the exact copy, inserting nothing", async () => {
    const d = await uploadAndWait(e.app, ana, "2026-11-22,-12.00,USD,Amazon Marketplace\n", { accountId: anaAcc("Revolut USD") });
    expect(d.rows![0]!.accountId).toBe(anaAcc("Revolut USD"));
    const count = async () => (await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id))).length;
    const before = await count();
    const res = await commit(d.id, [{ i: 0, accountId: anaAcc("Revolut EUR") }]);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Row 1 is USD but Revolut EUR is EUR. Pick another account." });
    expect(await count()).toBe(before);
    const none = await commit(d.id, [{ i: 0, include: false }]);
    expect(await none.json()).toEqual({ error: "Select at least one transaction" });
    expect((await commit(d.id, [{ i: 0, accountId: e.seeded.bor.accounts["Revolut EUR"] }])).status).toBe(404);
  });

  it("stores only cleaned, capped values from hostile model output", async () => {
    const good = (over: Record<string, unknown> = {}) => ({
      date: "2026-10-05",
      amount: "-3.00",
      currency: "EUR",
      description: "Bakery",
      merchant: null,
      category: null,
      isTransfer: false,
      pending: false,
      confidence: 0.9,
      ...over,
    });
    mock.respondNext({
      document: { kind: "bank_statement", institution: "Revolut", accountLabel: "IBAN SI56 1910 0000 0123 438", currency: "EUR" },
      transactions: [
        good({ amount: "1000000000000" }),
        good({ date: "2099-01-01" }),
        good({ category: "Crypto", description: "Coinbase" }),
        good({ description: `‮evil⁦ ${"x".repeat(500)}` }),
        ...Array.from({ length: 596 }, () => good()),
      ],
      warnings: [],
    });
    const d = await uploadAndWait(e.app, ana, PDF, { name: "hostile.pdf" });
    expect(d.status).toBe("ready");
    expect(d.skipped).toBe(2);
    expect(d.rows).toHaveLength(498);
    expect(d.warnings).toContain("Only the first 500 rows were read");
    expect(d.document!.accountLabel).toBe("IBAN •••3438");
    expect(row(d, "Coinbase").categoryId).toBeNull();
    const long = d.rows!.find((r) => r.description.startsWith("evil"))!;
    expect(Array.from(long.description)).toHaveLength(200);
    expect(JSON.stringify(d)).not.toMatch(/[‪-‮⁦-⁩]/);
  });

  it("stores a timeout as failed/AI_TIMEOUT with user copy, never model text", async () => {
    mock.failNext("timeout");
    const d = await uploadAndWait(e.app, ana, PDF, { name: "slow.pdf" });
    expect(d).toMatchObject({ status: "failed", errorCode: "AI_TIMEOUT", error: "Claude took too long. Try a smaller file.", rows: null });
    expect((await commit(d.id)).status).toBe(409);
  });

  it("fails with NOTHING_FOUND when no rows survive", async () => {
    mock.respondNext({ transactions: [] });
    const d = await uploadAndWait(e.app, ana, PDF, { name: "empty.pdf" });
    expect(d).toMatchObject({ status: "failed", errorCode: "NOTHING_FOUND", error: "We couldn't find any transactions in this file." });
  });

  it.each([
    ["XLSX (zip) bytes", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 6, 0]), 422, FILE_TYPE_COPY.unsupported],
    ["HEIC bytes", new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]), 422, FILE_TYPE_COPY.unsupported],
  ])("rejects %s", async (_name, bytes, status, error) => {
    const res = await uploadSmart(e.app, ana, bytes as Uint8Array);
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
  });

  it("asks for a file", async () => {
    const res = await e.app.request("/api/imports/smart", { method: "POST", headers: { cookie: ana }, body: new FormData() });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Choose a file" });
  });

  it("rate-limits uploads per day with Retry-After", async () => {
    const limited = createTestApp(e.t.db, {
      ai: { provider: new MockAiProvider(), config: aiConfig({ limits: { importsPerDay: 2, asksPerDay: 30, refreshesPerDay: 10 } }) },
    }).app;
    const cookie = await createVerifiedUser(limited, e.t.db, "smart-limit@example.test");
    await jsonRequest(limited, "POST", "/api/ai/consent", cookie);
    await uploadAndWait(limited, cookie, PDF);
    await uploadAndWait(limited, cookie, PDF);
    const third = await uploadSmart(limited, cookie, PDF);
    expect(third.status).toBe(429);
    expect(await third.json()).toEqual({ error: "You've reached today's limit. Try again tomorrow.", code: "RATE_LIMITED" });
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(80_000);
    // The Revolut fast path has no limit.
    expect((await uploadSmart(limited, cookie, REVOLUT)).status).toBe(202);
  });

  it("reserves quota before a run: parallel uploads and delete-and-reupload can't pass the caps", async () => {
    const limited = createTestApp(e.t.db, {
      ai: { provider: new MockAiProvider({ delayMs: 400 }), config: aiConfig({ limits: { importsPerDay: 3, asksPerDay: 30, refreshesPerDay: 10 } }) },
    }).app;
    const cookie = await createVerifiedUser(limited, e.t.db, "smart-race@example.test");
    await jsonRequest(limited, "POST", "/api/ai/consent", cookie);
    const first = await Promise.all(Array.from({ length: 5 }, () => uploadSmart(limited, cookie, PDF)));
    expect(first.map((r) => r.status).sort()).toEqual([202, 202, 429, 429, 429]);
    // Deleting a processing draft doesn't free its slot: the run is still in flight.
    const { id } = await first.find((r) => r.status === 202)!.json();
    expect((await jsonRequest(limited, "DELETE", `/api/imports/smart/${id}`, cookie)).status).toBe(204);
    expect((await uploadSmart(limited, cookie, PDF)).status).toBe(429);
    await new Promise((r) => setTimeout(r, 600));
    expect((await uploadSmart(limited, cookie, PDF)).status).toBe(202);
    // Three runs started today: the daily limit is reached.
    expect((await uploadSmart(limited, cookie, PDF)).status).toBe(429);
  });

  it("drops zero-amount rows and cuts long descriptions on the Revolut fast path", async () => {
    const header = REVOLUT.split("\n", 1)[0];
    const csv = [
      header,
      "CARD_PAYMENT,Current,2026-11-20 10:00:00,2026-11-20 11:00:00,Zero check,0.00,0.00,EUR,COMPLETED,100.00",
      `TRANSFER,Current,2026-11-21 10:00:00,2026-11-21 11:00:00,Ref ${"x".repeat(250)},-5.00,0.00,EUR,COMPLETED,95.00`,
    ].join("\n");
    const res = await uploadSmart(e.app, ana, csv, { name: "zero.csv" });
    expect(res.status).toBe(202);
    const d: DraftJson = await (await jsonRequest(e.app, "GET", `/api/imports/smart/${(await res.json()).id}`, ana)).json();
    expect(d.rows).toHaveLength(1);
    expect(d.skipped).toBe(1);
    expect(Array.from(d.rows![0]!.description)).toHaveLength(200);
  });

  it("refuses a file over the configured size", async () => {
    const small = createTestApp(e.t.db, { ai: { provider: new MockAiProvider(), config: aiConfig({ maxFileMb: 1 }) } }).app;
    const cookie = await createVerifiedUser(small, e.t.db, "smart-size@example.test");
    const res = await uploadSmart(small, cookie, new Uint8Array(2 * 1024 * 1024).fill(0x41));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "File is larger than 1 MB" });
  });

  it("reads long text in parts and joins every row", async () => {
    const lines = Array.from({ length: 2_500 }, (_, i) => `2026-11-01,-1.00,EUR,Long statement row ${i}`);
    const before = mock.calls.length;
    const d = await uploadAndWait(e.app, ana, lines.join("\n") + "\n", { name: "long.csv" });
    expect(d.status).toBe("ready");
    expect(d.rows).toHaveLength(2_500);
    const runs = mock.calls.slice(before);
    expect(runs.length).toBeGreaterThan(1);
    expect(runs.every((r) => Buffer.byteLength((r.input as ExtractInput).text!) <= 40 * 1024)).toBe(true);
    expect(runs[1]!.prompt).toContain(`part 2 of ${runs.length}`);
  });

  it("keeps the parts that worked when one part of a long file fails", async () => {
    const lines = Array.from({ length: 600 }, (_, i) => `2026-11-02,-1.00,EUR,Partial row ${i}`);
    mock.failNext("timeout");
    const d = await uploadAndWait(e.app, ana, lines.join("\n") + "\n", { name: "partial.csv" });
    expect(d.status).toBe("ready");
    expect(d.rows).toHaveLength(300);
    expect(d.warnings).toContain("1 of 2 parts of this file couldn't be read. Some transactions may be missing.");
  });

  it("reads a long PDF in ranges of 10 pages", async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 25; i++) doc.addPage();
    const before = mock.calls.length;
    const d = await uploadAndWait(e.app, ana, await doc.save(), { name: "year.pdf" });
    expect(d.status).toBe("ready");
    const prompts = mock.calls.slice(before).map((r) => r.prompt);
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain('pages "1-10"');
    expect(prompts[1]).toContain('pages "11-20"');
    expect(prompts[2]).toContain('pages "21-25"');
    expect(d.rows).toHaveLength(3);
  });

  it("reads an unparseable PDF in one run that walks every page", async () => {
    const compressed = enc("%PDF-1.7\n5 0 obj << /Type /ObjStm /N 40 /Filter /FlateDecode >> stream\nxx\nendstream\n%%EOF\n");
    expect(detectFileType(compressed)).toEqual({ ok: true, type: "pdf" });
    const before = mock.calls.length;
    const d = await uploadAndWait(e.app, ana, compressed, { name: "odd.pdf" });
    expect(d.status).toBe("ready");
    const runs = mock.calls.slice(before);
    expect(runs).toHaveLength(1);
    expect(runs[0]!.prompt).toContain("at most 20 pages per Read call");
  });

  it("isolates drafts: Bor gets 404 on Ana's, and lists only his own", async () => {
    const d = await uploadAndWait(e.app, ana, "2026-11-23,-2.00,EUR,Isolation check\n");
    const bor = await e.as("bor");
    expect((await jsonRequest(e.app, "GET", `/api/imports/smart/${d.id}`, bor)).status).toBe(404);
    expect((await commit(d.id, [], bor)).status).toBe(404);
    expect((await jsonRequest(e.app, "DELETE", `/api/imports/smart/${d.id}`, bor)).status).toBe(404);
    const list = await (await jsonRequest(e.app, "GET", "/api/imports/smart", bor)).json();
    expect(list.items.map((i: { id: string }) => i.id)).not.toContain(d.id);
    const own = await (await jsonRequest(e.app, "GET", "/api/imports/smart", ana)).json();
    expect(own.items).toContainEqual(expect.objectContaining({ id: d.id, filename: "statement.csv", status: "ready", rowCount: 1 }));
    expect((await jsonRequest(e.app, "GET", "/api/imports/smart/not-a-uuid", ana)).status).toBe(404);
  });

  it("discards a draft with DELETE", async () => {
    const d = await uploadAndWait(e.app, ana, "2026-11-23,-2.50,EUR,Discard me\n");
    expect((await jsonRequest(e.app, "DELETE", `/api/imports/smart/${d.id}`, ana)).status).toBe(204);
    expect((await jsonRequest(e.app, "GET", `/api/imports/smart/${d.id}`, ana)).status).toBe(404);
  });

  it("recovers drafts left processing at boot, and the cleanup job deletes expired ones", async () => {
    const base = { userId: e.seeded.ana.id, filename: "x.pdf", fileType: "pdf", fileSha256: "0", sizeBytes: 1 };
    const [stuck] = await e.t.db
      .insert(importDrafts)
      .values({ ...base, status: "processing", expiresAt: new Date(Date.now() + 86_400_000) })
      .returning();
    await recoverAiJobs(e.t.db);
    const [after] = await e.t.db.select().from(importDrafts).where(eq(importDrafts.id, stuck!.id));
    expect(after).toMatchObject({ status: "failed", errorCode: "AI_FAILED", error: "Interrupted. Upload the file again." });

    const past = new Date(Date.now() - 1000);
    const [expired] = await e.t.db.insert(importDrafts).values({ ...base, status: "ready", expiresAt: past }).returning();
    const [committed] = await e.t.db.insert(importDrafts).values({ ...base, status: "committed", expiresAt: past }).returning();
    await runAiCleanup(e.t.db);
    expect(await e.t.db.select().from(importDrafts).where(eq(importDrafts.id, expired!.id))).toHaveLength(0);
    expect(await e.t.db.select().from(importDrafts).where(eq(importDrafts.id, committed!.id))).toHaveLength(1);
  });
});
