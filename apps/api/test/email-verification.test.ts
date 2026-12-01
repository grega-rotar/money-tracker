import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sessions, users } from "../src/db/schema";
import { createOutbox, createSmtpMailer, type Mailer } from "../src/mail";
import { cookieHeader, createTestApp, postJson, signUp, type TestApp } from "./helpers/app";
import { startTestDb, type TestDb } from "./helpers/db";
import { closedPort, linkIn } from "./helpers/mail";

const VERIFY_PREFIX = "https://rovia.net/api/auth/verify-email?token=";

/** Turns an absolute https://rovia.net link into a path the in-process app can serve. */
const toPath = (url: string) => url.replace("https://rovia.net", "");

describe("email verification", () => {
  let t: TestDb;
  let app: TestApp;
  let outbox: ReturnType<typeof createOutbox>;

  beforeAll(async () => {
    t = await startTestDb();
    ({ app, outbox } = createTestApp(t.db));
  });
  afterAll(async () => {
    await t.close();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends exactly one confirmation email on sign-up", async () => {
    outbox.messages.length = 0;
    expect((await signUp(app, "new@example.test")).status).toBe(200);
    expect(outbox.messages).toHaveLength(1);
    const [m] = outbox.messages;
    expect(m!.to).toBe("new@example.test");
    expect(m!.from).toContain("no-reply@rovia.net");
    expect(m!.subject).toBe("Confirm your email for Money Tracker");
    expect(m!.text).toContain(VERIFY_PREFIX);
  });

  it("verifies, signs in and redirects to / when the link is opened", async () => {
    const link = linkIn(outbox.messages[0]!.text, VERIFY_PREFIX);
    const res = await app.request(toPath(link), { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(cookieHeader(res)).toContain("session_token=");

    const [u] = await t.db.select().from(users).where(eq(users.email, "new@example.test"));
    expect(u!.emailVerified).toBe(true);
    expect(await t.db.select().from(sessions).where(eq(sessions.userId, u!.id))).toHaveLength(1);

    const signIn = await postJson(app, "/api/auth/sign-in/email", {
      email: "new@example.test",
      password: "correct-horse-9",
    });
    expect(signIn.status).toBe(200);
  });

  it("redirects to /?error=invalid_token and sets nothing when the link is opened again", async () => {
    const link = linkIn(outbox.messages[0]!.text, VERIFY_PREFIX);
    const [u] = await t.db.select().from(users).where(eq(users.email, "new@example.test"));
    const before = (await t.db.select().from(sessions).where(eq(sessions.userId, u!.id))).length;

    const res = await app.request(toPath(link), { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/?error=invalid_token");
    expect(cookieHeader(res)).not.toContain("session_token=");
    expect(await t.db.select().from(sessions).where(eq(sessions.userId, u!.id))).toHaveLength(before);
  });

  it("redirects to /?error=invalid_token for a link older than 24 hours", async () => {
    outbox.messages.length = 0;
    await signUp(app, "late@example.test");
    const link = linkIn(outbox.messages[0]!.text, VERIFY_PREFIX);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 24 * 3600 * 1000 + 60_000);
    const res = await app.request(toPath(link), { redirect: "manual" });
    vi.useRealTimers();

    expect(res.headers.get("location")).toBe("/?error=invalid_token");
    const [u] = await t.db.select().from(users).where(eq(users.email, "late@example.test"));
    expect(u!.emailVerified).toBe(false);
  });

  it("resends the link, allowing 3 per hour per IP; the 4th returns 429", async () => {
    outbox.messages.length = 0;
    await signUp(app, "resend@example.test");
    outbox.messages.length = 0;
    const ip = { "x-forwarded-for": "198.51.100.20" };
    for (let i = 0; i < 3; i++) {
      const res = await postJson(app, "/api/auth/send-verification-email", { email: "resend@example.test" }, ip);
      expect(res.status).toBe(200);
    }
    expect(outbox.messages).toHaveLength(3);
    expect(outbox.messages[0]!.text).toContain(VERIFY_PREFIX);
    const fourth = await postJson(app, "/api/auth/send-verification-email", { email: "resend@example.test" }, ip);
    expect(fourth.status).toBe(429);
    expect(outbox.messages).toHaveLength(3);
  });
});

describe("email verification when SMTP is down", () => {
  let t: TestDb;
  afterAll(async () => {
    await t.close();
  });

  it("still signs up, logs the error with the recipient, and resends once SMTP is back", async () => {
    t = await startTestDb();
    const smtpDown = createSmtpMailer({
      host: "127.0.0.1",
      port: await closedPort(),
      from: "Money Tracker <no-reply@rovia.net>",
    });
    const outbox = createOutbox("Money Tracker <no-reply@rovia.net>");
    let current: Mailer = smtpDown;
    const switchable: Mailer = { send: (m) => current.send(m) };
    const logError = vi.fn();
    const { app } = createTestApp(t.db, { mailer: switchable, logError });

    const res = await signUp(app, "down@example.test");
    expect(res.status).toBe(200);
    expect(logError).toHaveBeenCalled();
    expect(JSON.stringify(logError.mock.calls)).toContain("down@example.test");

    current = outbox; // SMTP is back
    const resend = await postJson(app, "/api/auth/send-verification-email", { email: "down@example.test" });
    expect(resend.status).toBe(200);
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]!.to).toBe("down@example.test");
  });
});
