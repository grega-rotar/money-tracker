import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authAccounts, categories, sessions, users } from "../src/db/schema";
import {
  cookieHeader,
  createTestApp,
  markVerified,
  postJson,
  signIn,
  type TestApp,
} from "./helpers/app";
import { startTestDb, type TestDb } from "./helpers/db";

const ANA = { email: "ana@example.test", password: "correct-horse-9", name: "Ana" };

describe("auth (Better Auth)", () => {
  let t: TestDb;
  let app: TestApp;

  beforeAll(async () => {
    t = await startTestDb();
    app = createTestApp(t.db).app;
  });
  afterAll(async () => {
    await t.close();
  });

  const userCount = async () => (await t.db.select({ n: count() }).from(users))[0]!.n;

  it("signs up without creating a session and stores a password hash", async () => {
    const res = await postJson(app, "/api/auth/sign-up/email", ANA);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toBeNull();
    expect(res.headers.getSetCookie().some((c) => c.includes("session_token=") && !c.includes("Max-Age=0"))).toBe(false);

    const rows = await t.db.select().from(users).where(eq(users.email, ANA.email));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.emailVerified).toBe(false);

    const acc = await t.db.select().from(authAccounts).where(eq(authAccounts.userId, rows[0]!.id));
    expect(acc).toHaveLength(1);
    expect(acc[0]!.password).toBeTruthy();
    expect(acc[0]!.password).not.toContain(ANA.password);

    const s = await t.db.select().from(sessions).where(eq(sessions.userId, rows[0]!.id));
    expect(s).toHaveLength(0);
  });

  it("creates the 11 default categories right after sign-up", async () => {
    const [u] = await t.db.select().from(users).where(eq(users.email, ANA.email));
    const cats = await t.db.select().from(categories).where(eq(categories.userId, u!.id));
    expect(cats).toHaveLength(11);
  });

  it("rejects a duplicate email with the user-already-exists code", async () => {
    const res = await postJson(app, "/api/auth/sign-up/email", ANA);
    const body = await res.json();
    expect([BASE_ERROR_CODES.USER_ALREADY_EXISTS.code, BASE_ERROR_CODES.USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL.code]).toContain(body.code);
    expect(await userCount()).toBe(1);
  });

  it("rejects a short password with PASSWORD_TOO_SHORT", async () => {
    const res = await postJson(app, "/api/auth/sign-up/email", { ...ANA, email: "short@example.test", password: "short" });
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.PASSWORD_TOO_SHORT.code);
    expect(await userCount()).toBe(1);
  });

  it("rejects an invalid email with INVALID_EMAIL", async () => {
    const res = await postJson(app, "/api/auth/sign-up/email", { ...ANA, email: "not-an-email" });
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.INVALID_EMAIL.code);
    expect(await userCount()).toBe(1);
  });

  it("refuses sign-in for an unverified email with 403 EMAIL_NOT_VERIFIED and no session", async () => {
    const res = await postJson(app, "/api/auth/sign-in/email", { email: ANA.email, password: ANA.password });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.EMAIL_NOT_VERIFIED.code);
    expect((await t.db.select({ n: count() }).from(sessions))[0]!.n).toBe(0);
  });

  it("answers a wrong password and an unknown email with the same 401 INVALID_EMAIL_OR_PASSWORD", async () => {
    await markVerified(t.db, ANA.email);
    const wrong = await postJson(app, "/api/auth/sign-in/email", { email: ANA.email, password: "wrong-password-1" });
    const unknown = await postJson(app, "/api/auth/sign-in/email", { email: "ghost@example.test", password: "wrong-password-1" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await wrong.json()).code).toBe(BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD.code);
    expect((await unknown.json()).code).toBe(BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD.code);
  });

  it("GET /me returns email and base currency, and no password", async () => {
    const cookie = await signIn(app, ANA.email);
    const res = await app.request("/api/me", { headers: { cookie } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ email: "ana@example.test", baseCurrency: "EUR" });
    expect(JSON.stringify(body)).not.toMatch(/password/i);
  });

  it("sign-out deletes the session and /me then returns 401", async () => {
    const cookie = await signIn(app, ANA.email);
    const before = (await t.db.select({ n: count() }).from(sessions))[0]!.n;
    const out = await app.request("/api/auth/sign-out", {
      method: "POST",
      headers: { cookie, origin: "https://rovia.net" },
    });
    expect(out.status).toBe(200);
    expect((await t.db.select({ n: count() }).from(sessions))[0]!.n).toBe(before - 1);
    const me = await app.request("/api/me", { headers: { cookie } });
    expect(me.status).toBe(401);
  });

  it("rejects a sign-in from a foreign Origin and creates no session", async () => {
    const before = (await t.db.select({ n: count() }).from(sessions))[0]!.n;
    const res = await postJson(
      app,
      "/api/auth/sign-in/email",
      { email: ANA.email, password: ANA.password },
      { origin: "https://evil.example" },
    );
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.INVALID_ORIGIN.code);
    expect(cookieHeader(res)).not.toContain("session_token");
    expect((await t.db.select({ n: count() }).from(sessions))[0]!.n).toBe(before);
  });

  it("limits sign-in to 5 per 15 minutes per IP, and the limit survives an API restart", async () => {
    const ip = { "x-forwarded-for": "203.0.113.7" };
    const attempt = (a: TestApp) =>
      postJson(a, "/api/auth/sign-in/email", { email: ANA.email, password: "wrong-password-1" }, ip);
    for (let i = 0; i < 5; i++) expect((await attempt(app)).status).toBe(401);
    expect((await attempt(app)).status).toBe(429);

    // A new app + auth instance (an API restart) still sees the stored limit.
    const restarted = createTestApp(t.db).app;
    expect((await attempt(restarted)).status).toBe(429);
  });
});
