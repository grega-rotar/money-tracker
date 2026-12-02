import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recurringSeries } from "../src/db/schema";
import { recurringService } from "../src/services/recurring";
import { fxService } from "../src/services/fx";
import { jsonRequest, startSeeded, type SeededEnv } from "./helpers/seeded";

describe("recurring payments", () => {
  let e: SeededEnv;
  let cookie: string;
  const get = async () => (await jsonRequest(e.app, "GET", "/api/recurring", cookie)).json();

  beforeAll(async () => {
    e = await startSeeded();
    cookie = await e.as("ana");
  });
  afterAll(async () => {
    await e.close();
  });

  it("returns Netflix and Spotify with a monthly total of 2498", async () => {
    const body = await get();
    expect(body.items.map((s: { name: string; amount: number; nextExpected: string }) => [s.name, s.amount, s.nextExpected])).toEqual([
      ["Netflix", 1399, "2026-12-03"],
      ["Spotify", 1099, "2026-12-07"],
    ]);
    expect(body.monthlyTotal).toBe(2498);
    expect(body.currency).toBe("EUR");
  });

  it("drops an ignored series and never flags it again", async () => {
    const netflix = (await get()).items.find((s: { name: string }) => s.name === "Netflix");
    const res = await jsonRequest(e.app, "PATCH", `/api/recurring/${netflix.id}`, cookie, { ignored: true });
    expect(res.status).toBe(200);
    let body = await get();
    expect(body.items.map((s: { name: string }) => s.name)).toEqual(["Spotify"]);
    expect(body.monthlyTotal).toBe(1099);

    // Another Netflix payment arrives and detection runs again (as after a sync).
    await jsonRequest(e.app, "POST", "/api/transactions", cookie, {
      accountId: e.seeded.ana.accounts["Revolut EUR"],
      date: "2026-12-03",
      amount: -1399,
      description: "Netflix",
    });
    await recurringService(e.t.db, fxService(e.t.db)).refresh(e.seeded.ana.id);
    body = await get();
    expect(body.items.map((s: { name: string }) => s.name)).toEqual(["Spotify"]);
    const rows = await e.t.db.select().from(recurringSeries).where(eq(recurringSeries.userId, e.seeded.ana.id));
    expect(rows.find((r) => r.merchant === "netflix")!.ignored).toBe(true);
  });

  it("validates the ignored flag and hides other users' series", async () => {
    const spotify = (await get()).items[0];
    const bad = await jsonRequest(e.app, "PATCH", `/api/recurring/${spotify.id}`, cookie, { ignored: "yes" });
    expect(bad.status).toBe(422);
    const bor = await e.as("bor");
    expect((await jsonRequest(e.app, "PATCH", `/api/recurring/${spotify.id}`, bor, { ignored: true })).status).toBe(404);
    expect((await (await jsonRequest(e.app, "GET", "/api/recurring", bor)).json()).items).toEqual([]);
  });
});
