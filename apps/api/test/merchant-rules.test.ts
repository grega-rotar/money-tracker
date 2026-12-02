import { BUILT_IN_RULES } from "@money/core";
import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { merchantRules, transactions } from "../src/db/schema";
import { categoriser } from "../src/services/categoriser";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("merchant rules", () => {
  let e: SeededEnv;
  let cookie: string;
  const ana = () => e.seeded.ana;
  const insertTx = async (description: string, categoryName: string | null, source = "csv") => {
    const [row] = await e.t.db
      .insert(transactions)
      .values({
        userId: ana().id,
        accountId: ana().accounts["Revolut EUR"]!,
        date: "2026-11-27",
        amountMinor: -999,
        currency: "EUR",
        description,
        categoryId: categoryName ? ana().categories[categoryName]! : null,
        categorySource: categoryName ? "user" : null,
        source,
      })
      .returning();
    return row!;
  };
  const reload = async (id: string) => (await e.t.db.select().from(transactions).where(eq(transactions.id, id)))[0]!;

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("stores the built-in rules (user_id null) exactly as packages/core defines them", async () => {
    const rows = await e.t.db.select().from(merchantRules).where(isNull(merchantRules.userId));
    const stored = rows.map((r) => `${r.pattern} → ${r.categoryName}`).sort();
    expect(stored).toEqual(BUILT_IN_RULES.map((r) => `${r.pattern} → ${r.category}`).sort());
    for (const p of ["mercator", "spar", "lidl", "hofer", "tuš", "eurospin"]) expect(stored).toContain(`${p} → Groceries`);
    for (const p of ["netflix", "spotify", "youtube premium", "disney plus", "apple.com/bill"]) expect(stored).toContain(`${p} → Subscriptions`);
    for (const p of ["omv", "petrol", "mol", "uber", "bolt"]) expect(stored).toContain(`${p} → Transport`);
    for (const p of ["bolt food", "wolt", "glovo", "starbucks", "mcdonald"]) expect(stored).toContain(`${p} → Eating out`);
  });

  it("resolves built-in rules to the user's own categories", async () => {
    const c = categoriser(e.t.db);
    expect(await c.categoryFor(ana().id, "Bolt Food Ljubljana")).toBe(ana().categories["Eating out"]);
    expect(await c.categoryFor(e.seeded.bor.id, "Bolt Food Ljubljana")).toBe(e.seeded.bor.categories["Eating out"]);
    expect(await c.categoryFor(ana().id, "Unknown Shop d.o.o.")).toBeNull();
  });

  it("applyToMerchant creates amazon → Shopping and fills only uncategorised Amazon rows of that user", async () => {
    const amazon = ana().transactions.find((t) => t.description === "Amazon")!;
    const open1 = await insertTx("Amazon", null);
    const open2 = await insertTx("AMAZON 4521", null);
    const handSet = await insertTx("Amazon", "Other");
    const borAmazon = e.seeded.bor.transactions.find((t) => t.description === "Amazon")!;

    const res = await jsonRequest(e.app, "PATCH", `/api/transactions/${amazon.id}`, cookie, {
      categoryId: ana().categories["Shopping"],
      applyToMerchant: true,
    });
    expect(res.status).toBe(200);

    const rules = await e.t.db.select().from(merchantRules).where(eq(merchantRules.userId, ana().id));
    expect(rules.map((r) => [r.pattern, r.categoryId])).toEqual([["amazon", ana().categories["Shopping"]]]);
    expect(await reload(open1.id)).toMatchObject({ categoryId: ana().categories["Shopping"], categorySource: "rule" });
    expect(await reload(open2.id)).toMatchObject({ categoryId: ana().categories["Shopping"], categorySource: "rule" });
    expect(await reload(handSet.id)).toMatchObject({ categoryId: ana().categories["Other"], categorySource: "user" });
    expect((await reload(borAmazon.id)).categoryId).toBeNull();
  });

  it("never re-categorises a transaction the user categorised by hand", async () => {
    const mine = await insertTx("Hofer", "Other");
    const other = await insertTx("Hofer", null);
    const res = await jsonRequest(e.app, "PATCH", `/api/transactions/${other.id}`, cookie, {
      categoryId: ana().categories["Groceries"],
      applyToMerchant: true,
    });
    expect(res.status).toBe(200);
    expect(await reload(mine.id)).toMatchObject({ categoryId: ana().categories["Other"], categorySource: "user" });
    expect(await reload(other.id)).toMatchObject({ categoryId: ana().categories["Groceries"], categorySource: "user" });
  });

  it("updates the existing user rule instead of adding a second one", async () => {
    const t = await insertTx("Amazon", null);
    await jsonRequest(e.app, "PATCH", `/api/transactions/${t.id}`, cookie, {
      categoryId: ana().categories["Other"],
      applyToMerchant: true,
    });
    const rules = await e.t.db
      .select()
      .from(merchantRules)
      .where(and(eq(merchantRules.userId, ana().id), eq(merchantRules.pattern, "amazon")));
    expect(rules).toHaveLength(1);
    expect(rules[0]!.categoryId).toBe(ana().categories["Other"]);
  });
});
