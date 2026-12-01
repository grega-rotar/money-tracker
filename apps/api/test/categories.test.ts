import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { budgets, merchantRules, transactions } from "../src/db/schema";
import { createVerifiedUser } from "./helpers/app";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

const DEFAULTS = [
  "Groceries",
  "Eating out",
  "Transport",
  "Housing",
  "Subscriptions",
  "Shopping",
  "Health",
  "Entertainment",
  "Travel",
  "Income",
  "Other",
];

describe("categories", () => {
  let e: SeededEnv;
  let cookie: string;
  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("gives a new user exactly the 11 defaults, in order", async () => {
    const fresh = await createVerifiedUser(e.app, e.t.db, "fresh@example.test");
    const res = await jsonRequest(e.app, "GET", "/api/categories", fresh);
    expect(res.status).toBe(200);
    const { items } = await res.json();
    expect(items.map((c: { name: string }) => c.name)).toEqual(DEFAULTS);
  });

  it("creates a category, and refuses a second one with the same name in any case", async () => {
    const res = await jsonRequest(e.app, "POST", "/api/categories", cookie, { name: "Pets", icon: "paw", color: "#8E6C3A" });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ name: "Pets", icon: "paw", color: "#8E6C3A" });

    const dup = await jsonRequest(e.app, "POST", "/api/categories", cookie, { name: "pets", icon: "paw", color: "#8E6C3A" });
    expect(dup.status).toBe(409);
    expect(await dup.json()).toEqual({ error: "Category already exists" });
  });

  it("requires a name", async () => {
    const res = await jsonRequest(e.app, "POST", "/api/categories", cookie, { name: " " });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "Name is required" });
  });

  it("renames a category, refusing a name that is taken", async () => {
    const created = await (await jsonRequest(e.app, "POST", "/api/categories", cookie, { name: "Gifts" })).json();
    const taken = await jsonRequest(e.app, "PATCH", `/api/categories/${created.id}`, cookie, { name: "groceries" });
    expect(taken.status).toBe(409);
    const ok = await jsonRequest(e.app, "PATCH", `/api/categories/${created.id}`, cookie, { name: "Presents" });
    expect(ok.status).toBe(200);
    expect((await ok.json()).name).toBe("Presents");
  });

  it("deleting Groceries uncategorises its 6 transactions and drops its rules and budget", async () => {
    const groceries = e.seeded.ana.categories["Groceries"]!;
    await e.t.db.insert(merchantRules).values({ userId: e.seeded.ana.id, pattern: "hofer", categoryId: groceries });
    const inGroceries = await e.t.db.select().from(transactions).where(eq(transactions.categoryId, groceries));
    expect(inGroceries).toHaveLength(6);

    const res = await jsonRequest(e.app, "DELETE", `/api/categories/${groceries}`, cookie);
    expect(res.status).toBe(204);

    const ids = inGroceries.map((t) => t.id);
    const after = await e.t.db.select().from(transactions).where(eq(transactions.userId, e.seeded.ana.id));
    const formerly = after.filter((t) => ids.includes(t.id));
    expect(formerly).toHaveLength(6);
    expect(formerly.every((t) => t.categoryId === null && t.categorySource === null)).toBe(true);
    expect(await e.t.db.select().from(merchantRules).where(eq(merchantRules.categoryId, groceries))).toHaveLength(0);
    expect(
      await e.t.db.select().from(budgets).where(and(eq(budgets.userId, e.seeded.ana.id), eq(budgets.categoryId, groceries))),
    ).toHaveLength(0);

    const list = await (await jsonRequest(e.app, "GET", `/api/transactions?month=2026-11&q=lidl`, cookie)).json();
    expect(list.items.every((t: { categoryName: string | null }) => t.categoryName === null)).toBe(true);
  });

  it("answers another user's category with 404", async () => {
    const bors = e.seeded.bor.categories["Groceries"]!;
    expect((await jsonRequest(e.app, "PATCH", `/api/categories/${bors}`, cookie, { name: "x" })).status).toBe(404);
    expect((await jsonRequest(e.app, "DELETE", `/api/categories/${bors}`, cookie)).status).toBe(404);
  });
});
