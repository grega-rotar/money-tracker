import { expo } from "@better-auth/expo";
import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { DEFAULT_CATEGORIES } from "@money/core";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import * as z from "zod";
import type { Db } from "./db/client";
import * as schema from "./db/schema";

export const TRUSTED_ORIGINS = ["https://rovia.net", "moneytracker://"];

const DAY = 60 * 60 * 24;
const MIN_PASSWORD_LENGTH = 10;

/**
 * PRD US-002 wants sign-up to answer a malformed email with INVALID_EMAIL and a taken
 * email with the user-already-exists code. Better Auth 1.7 instead rejects malformed
 * emails in body validation (VALIDATION_ERROR) and, with requireEmailVerification on,
 * answers duplicates with a generic success. This hook restores the PRD behaviour,
 * keeping Better Auth's own check order: email, then password length, then duplicate.
 */
const signUpChecks = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/sign-up/email") return;
  const body = (ctx.body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof body.email !== "string" || !z.email().safeParse(body.email).success) {
    throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.INVALID_EMAIL);
  }
  if (typeof body.password !== "string" || body.password.length < MIN_PASSWORD_LENGTH) return;
  const existing = await ctx.context.internalAdapter.findUserByEmail(body.email.toLowerCase());
  if (existing) {
    throw APIError.from("UNPROCESSABLE_ENTITY", BASE_ERROR_CODES.USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL);
  }
});

export interface AuthDeps {
  db: Db;
  /** Public origin of the API, e.g. https://rovia.net (BETTER_AUTH_URL). */
  baseURL: string;
  secret: string;
  /** Extra trusted origins, for local development only (e.g. http://localhost:8081). */
  extraTrustedOrigins?: string[];
}

export function createAuth(deps: AuthDeps) {
  const { db } = deps;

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
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      requireEmailVerification: true,
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await db
              .insert(schema.categories)
              .values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: user.id })));
          },
        },
      },
    },
    hooks: { before: signUpChecks },
    advanced: {
      // Better Auth skips origin checks when it detects a test runner; keep them on so the
      // tests exercise production behaviour.
      disableOriginCheck: false,
    },
    plugins: [expo()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
