import { expo } from "@better-auth/expo";
import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwtVerify } from "jose";
import * as z from "zod";
import type { Db } from "./db/client";
import { defaultCategoryRows } from "./db/default-categories";
import * as schema from "./db/schema";
import type { Mailer } from "./mail";

export const TRUSTED_ORIGINS = ["https://rovia.net", "moneytracker://"];

const DAY = 60 * 60 * 24;
const MIN_PASSWORD_LENGTH = 10;

/**
 * PRD US-002 wants sign-up to answer a malformed email with INVALID_EMAIL and a taken
 * email with the user-already-exists code. Better Auth 1.7 instead rejects malformed
 * emails in body validation (VALIDATION_ERROR) and, with requireEmailVerification on,
 * answers duplicates with a generic success. This restores the PRD behaviour, keeping
 * Better Auth's own check order: email, then password length, then duplicate.
 */
type HookCtx = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

async function signUpChecks(ctx: HookCtx): Promise<void> {
  const body = (ctx.body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof body.email !== "string" || !z.email().safeParse(body.email).success) {
    throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.INVALID_EMAIL);
  }
  if (typeof body.password !== "string" || body.password.length < MIN_PASSWORD_LENGTH) return;
  const existing = await ctx.context.internalAdapter.findUserByEmail(body.email.toLowerCase());
  if (existing) {
    throw APIError.from("UNPROCESSABLE_ENTITY", BASE_ERROR_CODES.USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL);
  }
}

/**
 * PRD US-018: a verification link that is invalid, expired (older than 24 h) or already
 * used sets nothing and redirects to `/?error=invalid_token`. Better Auth on its own
 * redirects a used link to the callback without an error and uses upper-case codes.
 * The redirect target is the callback only when it is a trusted origin or a relative path.
 */
async function verifyEmailChecks(ctx: HookCtx): Promise<void> {
  const query = (ctx.query ?? {}) as { token?: string; callbackURL?: string };
  const callback = query.callbackURL ?? "/";
  const target = ctx.context.isTrustedOrigin(callback, { allowRelativePaths: true }) ? callback : "/";
  const fail = () => {
    throw ctx.redirect(`${target}${target.includes("?") ? "&" : "?"}error=invalid_token`);
  };
  let email: unknown;
  try {
    const { payload } = await jwtVerify(query.token ?? "", new TextEncoder().encode(ctx.context.secret), {
      algorithms: ["HS256"],
    });
    email = payload.email;
  } catch {
    return fail();
  }
  if (typeof email !== "string") return fail();
  const user = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
  if (!user || user.user.emailVerified) return fail();
}

// A before hook must return nothing: a returned value replaces the endpoint's response.
const beforeHooks = createAuthMiddleware(async (ctx) => {
  if (ctx.path === "/sign-up/email") await signUpChecks(ctx);
  if (ctx.path === "/verify-email") await verifyEmailChecks(ctx);
});

export interface AuthDeps {
  db: Db;
  /** Public origin of the API, e.g. https://rovia.net (BETTER_AUTH_URL). */
  baseURL: string;
  secret: string;
  /** Extra trusted origins, for local development only (e.g. http://localhost:8081). */
  extraTrustedOrigins?: string[];
  mailer: Mailer;
  /** Called before a user is deleted: revokes their bank connections at the provider. */
  beforeDeleteUser?: (userId: string) => Promise<void>;
  /** Where delivery failures are reported. Defaults to console.error. */
  logError?: (message: string, meta: Record<string, unknown>) => void;
}

export function createAuth(deps: AuthDeps) {
  const { db, mailer } = deps;
  const logError = deps.logError ?? ((message, meta) => console.error(message, meta));

  /** Sends an email; a delivery failure is logged with the recipient and never thrown. */
  async function sendEmail(to: string, subject: string, text: string) {
    try {
      await mailer.send({ to, subject, text });
    } catch (error) {
      logError("Failed to send email", { to, subject, error: String(error) });
    }
  }

  return betterAuth({
    baseURL: deps.baseURL,
    basePath: "/api/auth",
    secret: deps.secret,
    trustedOrigins: [...TRUSTED_ORIGINS, ...(deps.extraTrustedOrigins ?? [])],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        users: schema.users,
        sessions: schema.sessions,
        auth_accounts: schema.authAccounts,
        verifications: schema.verifications,
        rate_limits: schema.rateLimits,
      },
    }),
    user: {
      modelName: "users",
      additionalFields: {
        baseCurrency: { type: "string", required: false, defaultValue: "EUR", input: false },
      },
      // POST /auth/delete-user with the password. Every user-data table cascades from users.
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          await deps.beforeDeleteUser?.(user.id);
        },
      },
    },
    session: {
      modelName: "sessions",
      expiresIn: 30 * DAY,
      updateAge: DAY,
    },
    account: { modelName: "auth_accounts" },
    verification: { modelName: "verifications" },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rate_limits",
      customRules: {
        "/sign-in/email": { window: 900, max: 5 },
        "/send-verification-email": { window: 3600, max: 3 },
        "/request-password-reset": { window: 3600, max: 3 },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url, token }) => {
        // Link straight to the reset form (the validated redirectTo), not the API. Email clients
        // don't open custom schemes like moneytracker://, so those fall back to the web form.
        const fallback = `${deps.baseURL}/reset-password`;
        const requested = new URL(new URL(url).searchParams.get("callbackURL") || fallback, deps.baseURL);
        const link = /^https?:$/.test(requested.protocol) ? requested : new URL(fallback);
        link.searchParams.set("token", token);
        await sendEmail(
          user.email,
          "Reset your Money Tracker password",
          `Someone asked to reset the password for your Money Tracker account.\n\n` +
            `Choose a new password here (the link works once and expires in 1 hour):\n${link.toString()}\n\n` +
            `If this wasn't you, ignore this email. Your password stays the same.`,
        );
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 86400,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(
          user.email,
          "Confirm your email for Money Tracker",
          `Welcome to Money Tracker.\n\nConfirm your email address to finish signing up:\n${url}\n\n` +
            `The link expires in 24 hours. If you didn't sign up, ignore this email.`,
        );
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await db.insert(schema.categories).values(defaultCategoryRows(user.id));
          },
        },
      },
    },
    hooks: { before: beforeHooks },
    advanced: {
      // Better Auth skips origin checks when it detects a test runner; keep them on so the
      // tests exercise production behaviour.
      disableOriginCheck: false,
    },
    plugins: [expo()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
