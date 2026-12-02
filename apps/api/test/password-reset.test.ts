import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sessions, users } from "../src/db/schema";
import type { createOutbox } from "../src/mail";
import { createTestApp, createVerifiedUser, postJson, type TestApp } from "./helpers/app";
import { startTestDb, type TestDb } from "./helpers/db";
import { linkIn } from "./helpers/mail";

const ANA = "ana@example.test";
const RESET_PREFIX = "https://rovia.net/reset-password?token=";
const REDIRECT = "https://rovia.net/reset-password";

describe("password reset", () => {
  let t: TestDb;
  let app: TestApp;
  let outbox: ReturnType<typeof createOutbox>;

  const requestReset = (email: string, headers: Record<string, string> = {}) =>
    postJson(app, "/api/auth/request-password-reset", { email, redirectTo: REDIRECT }, headers);
  const tokenFromOutbox = () =>
    new URL(linkIn(outbox.messages.at(-1)!.text, RESET_PREFIX)).searchParams.get("token")!;
  const signInStatus = async (password: string) => {
    const res = await postJson(app, "/api/auth/sign-in/email", { email: ANA, password });
    return { status: res.status, code: res.status === 200 ? null : (await res.json()).code };
  };

  beforeAll(async () => {
    t = await startTestDb();
    ({ app, outbox } = createTestApp(t.db));
    await createVerifiedUser(app, t.db, ANA);
  });
  afterAll(async () => {
    await t.close();
  });
  beforeEach(() => {
    outbox.messages.length = 0;
  });

  it("emails a reset link for a known address", async () => {
    const res = await requestReset(ANA);
    expect(res.status).toBe(200);
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]!.to).toBe(ANA);
    expect(outbox.messages[0]!.subject).toBe("Reset your Money Tracker password");
    expect(outbox.messages[0]!.text).toContain(RESET_PREFIX);
  });

  it("sends an https link even when the app asks for its own scheme", async () => {
    const res = await postJson(app, "/api/auth/request-password-reset", {
      email: ANA,
      redirectTo: "moneytracker:///reset-password",
    });
    expect(res.status).toBe(200);
    expect(outbox.messages.at(-1)!.text).toContain(RESET_PREFIX);
    expect(outbox.messages.at(-1)!.text).not.toContain("moneytracker:");
  });

  it("answers an unknown address with the same 200 and sends nothing", async () => {
    const known = await requestReset(ANA);
    outbox.messages.length = 0;
    const unknown = await requestReset("nobody@example.test");
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toEqual(await known.json());
    expect(outbox.messages).toHaveLength(0);
  });

  it("rejects a short new password with PASSWORD_TOO_SHORT", async () => {
    await requestReset(ANA);
    const res = await postJson(app, "/api/auth/reset-password", { token: tokenFromOutbox(), newPassword: "short" });
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.PASSWORD_TOO_SHORT.code);
  });

  it("changes the password, deletes every earlier session, and the token works once", async () => {
    const [u] = await t.db.select().from(users).where(eq(users.email, ANA));
    // Two devices signed in before the reset.
    expect((await signInStatus("correct-horse-9")).status).toBe(200);
    expect((await signInStatus("correct-horse-9")).status).toBe(200);
    const before = await t.db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, u!.id));
    expect(before.length).toBeGreaterThanOrEqual(2);

    await requestReset(ANA);
    const token = tokenFromOutbox();
    const res = await postJson(app, "/api/auth/reset-password", { token, newPassword: "new-horse-battery-7" });
    expect(res.status).toBe(200);

    expect(await signInStatus("correct-horse-9")).toEqual({
      status: 401,
      code: BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD.code,
    });
    expect((await signInStatus("new-horse-battery-7")).status).toBe(200);
    const survivors = await t.db
      .select()
      .from(sessions)
      .where(inArray(sessions.id, before.map((s) => s.id)));
    expect(survivors).toHaveLength(0);

    // Reusing the token fails and leaves the password as it is.
    const reuse = await postJson(app, "/api/auth/reset-password", { token, newPassword: "another-horse-8" });
    expect((await reuse.json()).code).toBe(BASE_ERROR_CODES.INVALID_TOKEN.code);
    expect((await signInStatus("new-horse-battery-7")).status).toBe(200);
  });

  it("rejects a token older than 1 hour with INVALID_TOKEN", async () => {
    await requestReset(ANA);
    const token = tokenFromOutbox();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 3600 * 1000 + 60_000);
    const res = await postJson(app, "/api/auth/reset-password", { token, newPassword: "late-horse-battery-1" });
    vi.useRealTimers();
    expect((await res.json()).code).toBe(BASE_ERROR_CODES.INVALID_TOKEN.code);
    expect((await signInStatus("new-horse-battery-7")).status).toBe(200);
  });

  it("allows 3 reset requests per hour per IP; the 4th returns 429", async () => {
    const ip = { "x-forwarded-for": "198.51.100.99" };
    for (let i = 0; i < 3; i++) expect((await requestReset(ANA, ip)).status).toBe(200);
    expect((await requestReset(ANA, ip)).status).toBe(429);
  });

});
