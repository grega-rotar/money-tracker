import { eq } from "drizzle-orm";
import { createApp } from "../../src/app";
import { createAuth } from "../../src/auth";
import { users } from "../../src/db/schema";
import type { Db } from "../../src/db/client";
import { createOutbox, type Mailer } from "../../src/mail";
import type { BankProvider } from "../../src/bank/provider";
import { MockEnableBanking } from "../mocks/enable-banking";
import { bankRevoker } from "../../src/services/bank-revoke";
import type { AiDeps } from "../../src/routes/ai";

export const TEST_ORIGIN = "https://rovia.net";
export const TEST_SECRET = "test-secret-test-secret-test-secret-0123456789";

let ipCounter = 0;
/** A fresh client IP per call, so the sign-in rate limit only applies where a test wants it. */
export function freshIp(): string {
  ipCounter += 1;
  return `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

export const TEST_MAIL_FROM = "Money Tracker <no-reply@rovia.net>";
/** 32 bytes, base64. Test-only. */
export const TEST_BANK_TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");

export interface TestAppOptions {
  mailer?: Mailer;
  logError?: (message: string, meta: Record<string, unknown>) => void;
  bank?: BankProvider;
  /** AI features; off when absent (the default), so existing suites are unchanged. */
  ai?: AiDeps;
  /** App clock; real time when absent. */
  now?: () => Date;
}

export function createTestApp(db: Db, opts: TestAppOptions = {}) {
  const outbox = createOutbox(TEST_MAIL_FROM);
  const bank = opts.bank ?? new MockEnableBanking();
  const auth = createAuth({
    beforeDeleteUser: bankRevoker(db, bank, TEST_BANK_TOKEN_KEY),
    db,
    baseURL: TEST_ORIGIN,
    secret: TEST_SECRET,
    mailer: opts.mailer ?? outbox,
    logError: opts.logError ?? (() => undefined),
  });
  const app = createApp({ db, auth, bank, bankTokenKey: TEST_BANK_TOKEN_KEY, publicUrl: TEST_ORIGIN, ai: opts.ai, now: opts.now });
  return { app, auth, outbox, bank };
}

export type TestApp = ReturnType<typeof createTestApp>["app"];

export async function postJson(
  app: TestApp,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": freshIp(), ...headers },
    body: JSON.stringify(body),
  });
}

/** Returns "name=value" pairs from Set-Cookie headers, ready for a Cookie header. */
export function cookieHeader(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

export async function signUp(app: TestApp, email: string, password = "correct-horse-9", name = "Test") {
  return postJson(app, "/api/auth/sign-up/email", { email, password, name });
}

export async function markVerified(db: Db, email: string) {
  await db.update(users).set({ emailVerified: true }).where(eq(users.email, email));
}

/** Signs up, verifies and signs in; returns the session Cookie header. */
export async function createVerifiedUser(app: TestApp, db: Db, email: string, password = "correct-horse-9") {
  await signUp(app, email, password);
  await markVerified(db, email);
  return signIn(app, email, password);
}

export async function signIn(app: TestApp, email: string, password = "correct-horse-9") {
  const res = await postJson(app, "/api/auth/sign-in/email", { email, password });
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${await res.text()}`);
  return cookieHeader(res);
}
