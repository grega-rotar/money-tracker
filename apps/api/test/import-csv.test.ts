import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { categories, imports, transactions } from "../src/db/schema";
import { createVerifiedUser } from "./helpers/app";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

const FIXTURE = readFileSync(new URL("../../../packages/core/fixtures/revolut-2026-11.csv", import.meta.url), "utf8");

describe("Revolut CSV import", () => {
  let e: SeededEnv;
  let cookie: string;
  let accountId: string;

  const upload = (content: string | Blob, account = accountId, name = "revolut-2026-11.csv") => {
    const form = new FormData();
    form.append("accountId", account);
    form.append("file", typeof content === "string" ? new Blob([content], { type: "text/csv" }) : content, name);
    return e.app.request("/api/imports/revolut-csv", { method: "POST", headers: { cookie }, body: form });
  };
  const rowsOf = () => e.t.db.select().from(transactions).where(eq(transactions.accountId, accountId));

  beforeAll(async () => {
    e = await startSeeded();
    // A fresh user, so the fixture can't collide with Ana's seeded rows (PRD §12).
    cookie = await createVerifiedUser(e.app, e.t.db, "importer@example.test");
    const acc = await (
      await jsonRequest(e.app, "POST", "/api/accounts", cookie, { name: "Revolut EUR", currency: "EUR", openingBalance: 100000 })
    ).json();
    accountId = acc.id;
  });
  afterAll(async () => {
    await e.close();
  });

  it("imports 6 completed rows and skips 2", async () => {
    const res = await upload(FIXTURE);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ imported: 6, duplicates: 0, skipped: 2 });
    const rows = await rowsOf();
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.source === "csv" && r.currency === "EUR" && r.dedupeKey)).toBe(true);
    expect(rows.find((r) => r.description === "Cash at Ljubljana Center")!.amountMinor).toBe(-5100);
    expect(rows.find((r) => r.description === "Exchanged to USD")!.isTransfer).toBe(1);
    const [log] = await e.t.db.select().from(imports).where(eq(imports.accountId, accountId));
    expect(log).toMatchObject({ filename: "revolut-2026-11.csv", imported: 6, duplicates: 0, skipped: 2 });
  });

  it("finds 6 duplicates when the same file is uploaded again", async () => {
    const res = await upload(FIXTURE);
    expect(await res.json()).toEqual({ imported: 0, duplicates: 6, skipped: 2 });
    expect(await rowsOf()).toHaveLength(6);
  });

  it("categorises Mercator and Spar as Groceries and Netflix as Subscriptions", async () => {
    const rows = await rowsOf();
    const cats = await e.t.db.select().from(categories).where(eq(categories.userId, rows[0]!.userId));
    const name = (id: string | null) => cats.find((c) => c.id === id)?.name ?? null;
    const byDesc = (d: string) => rows.find((r) => r.description === d)!;
    expect(name(byDesc("Mercator").categoryId)).toBe("Groceries");
    expect(name(byDesc("Spar").categoryId)).toBe("Groceries");
    expect(name(byDesc("Netflix").categoryId)).toBe("Subscriptions");
    expect(byDesc("Mercator").categorySource).toBe("rule");
    expect(byDesc("To MAJA NOVAK").categoryId).toBeNull();
  });

  it("rejects a file with rows in another currency and imports nothing", async () => {
    const usdRow = "CARD_PAYMENT,Current,2026-11-20 10:00:00,2026-11-20 10:00:01,Amazon,-129.99,0.00,USD,COMPLETED,10.00";
    const fresh = FIXTURE.replace("Mercator,-42.50", "Mercator Center,-42.51").trimEnd() + `\n${usdRow}\n`;
    const before = (await rowsOf()).length;
    const res = await upload(fresh);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: "File contains USD rows but account Revolut EUR is EUR. Pick the matching account or split the file.",
    });
    expect(await rowsOf()).toHaveLength(before);
  });

  it("rejects a file over 5 MB with 413", async () => {
    const big = FIXTURE + "x".repeat(5 * 1024 * 1024);
    const res = await upload(big);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "File is larger than 5 MB" });
  });

  it("reports a malformed file", async () => {
    const res = await upload("Type,Amount\nCARD_PAYMENT,-1.00\n");
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/^Missing column: /);
  });

  it("answers another user's account with 404", async () => {
    const res = await upload(FIXTURE, e.seeded.bor.accounts["Revolut EUR"]!);
    expect(res.status).toBe(404);
    const borRows = await e.t.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, e.seeded.bor.accounts["Revolut EUR"]!), eq(transactions.source, "csv")));
    expect(borRows).toHaveLength(0);
  });
});
