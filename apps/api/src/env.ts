import { aiConfigFromEnv } from "./ai/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function list(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get port() {
    return Number(process.env.PORT ?? 3000);
  },
  get betterAuthUrl() {
    return required("BETTER_AUTH_URL");
  },
  get betterAuthSecret() {
    return required("BETTER_AUTH_SECRET");
  },
  get smtp() {
    return {
      host: required("SMTP_HOST"),
      port: Number(process.env.SMTP_PORT ?? 587),
      user: process.env.SMTP_USER || undefined,
      pass: process.env.SMTP_PASS || undefined,
      from: process.env.MAIL_FROM || "Money Tracker <no-reply@rovia.net>",
    };
  },
  get bankTokenKey() {
    return required("BANK_TOKEN_KEY");
  },
  /** "mock" uses the stand-in provider (local development); anything else is Enable Banking. */
  get bankProvider() {
    return process.env.BANK_PROVIDER ?? "enable_banking";
  },
  get enableBanking() {
    return { appId: required("ENABLE_BANKING_APP_ID"), privateKeyPem: required("ENABLE_BANKING_PRIVATE_KEY").replace(/\\n/g, "\n") };
  },
  /** AI features (Smart import, Insights); null when AI_PROVIDER is unset (off). */
  get ai() {
    return aiConfigFromEnv(process.env);
  },
  /** Development only: extra origins such as http://localhost:8081. */
  get extraTrustedOrigins() {
    return list("DEV_TRUSTED_ORIGINS");
  },
};
