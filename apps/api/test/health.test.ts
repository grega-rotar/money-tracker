import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "./helpers/app";
import { startTestDb, type TestDb } from "./helpers/db";

describe("GET /health", () => {
  let t: TestDb;
  beforeAll(async () => {
    t = await startTestDb();
  });
  afterAll(async () => {
    await t.close();
  });

  it("returns 200 and db up while the database is running", async () => {
    const { app } = createTestApp(t.db);
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "up" });
  });

  it("returns 503 and db down once the database is stopped", async () => {
    const { app } = createTestApp(t.db);
    await t.container.stop();
    const res = await app.request("/api/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, db: "down" });
  });
});
