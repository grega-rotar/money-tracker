import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  jsonb,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ------------------------------------------------------------------ */
/* Better Auth tables (renamed via modelName so they don't clash with  */
/* money `accounts`). JS keys are the field names Better Auth expects. */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  baseCurrency: text("base_currency").notNull().default("EUR"),
  /** When the user allowed Claude to read their files and spending summary (null = not yet). */
  aiConsentAt: timestamp("ai_consent_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const rateLimits = pgTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ------------------------------------------------------------------ */
/* Money tables. Every user-data table has user_id. Amounts are        */
/* INTEGER minor units plus an ISO-4217 currency code.                 */
/* ------------------------------------------------------------------ */

export const bankConnections = pgTable(
  "bank_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    institutionId: text("institution_id").notNull(),
    institutionName: text("institution_name").notNull(),
    status: text("status").notNull().default("pending"),
    state: text("state").notNull().unique(),
    stateUsedAt: timestamp("state_used_at", { withTimezone: true }),
    redirectTarget: text("redirect_target").notNull().default("web"),
    sessionEnc: text("session_enc"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("bank_connections_user_id_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    openingBalanceMinor: integer("opening_balance_minor").notNull().default(0),
    bankConnectionId: uuid("bank_connection_id").references(() => bankConnections.id, {
      onDelete: "set null",
    }),
    providerAccountId: text("provider_account_id"),
    createdAt: createdAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("tag"),
    color: text("color").notNull().default("#8A8A8A"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("categories_user_name_uq").on(t.userId, sql`lower(${t.name})`)],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    description: text("description").notNull(),
    /** lower(unaccent(description)), maintained by a trigger. */
    searchText: text("search_text").notNull().default(""),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    /** "user" (set by hand, never overwritten by rules), "rule", "ai" (an AI suggestion accepted unchanged), or null. */
    categorySource: text("category_source"),
    /** "manual" | "csv" | "bank" | "smart" */
    source: text("source").notNull(),
    isTransfer: integer("is_transfer").notNull().default(0),
    transferPairId: uuid("transfer_pair_id"),
    dedupeKey: text("dedupe_key"),
    externalId: text("external_id"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("transactions_user_date_idx").on(t.userId, t.date.desc(), t.id.desc()),
    index("transactions_account_idx").on(t.accountId),
    uniqueIndex("transactions_account_dedupe_uq").on(t.accountId, t.dedupeKey),
    index("transactions_search_trgm_idx").using("gin", sql`${t.searchText} gin_trgm_ops`),
  ],
);

export const merchantRules = pgTable(
  "merchant_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = built-in rule shared by every user. */
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    pattern: text("pattern").notNull(),
    /** Set for user rules. */
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "cascade" }),
    /** Set for built-in rules: resolved to the user's category with this name. */
    categoryName: text("category_name"),
    createdAt: createdAt(),
  },
  (t) => [index("merchant_rules_user_idx").on(t.userId)],
);

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    amountMinor: integer("amount_minor").notNull(),
    /** "YYYY-MM": applies from this month until a later row replaces it. */
    fromMonth: text("from_month").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("budgets_user_cat_month_uq").on(t.userId, t.categoryId, t.fromMonth)],
);

export const fxRates = pgTable(
  "fx_rates",
  {
    date: date("date", { mode: "string" }).notNull(),
    currency: text("currency").notNull(),
    ratePerEur: numeric("rate_per_eur", { precision: 20, scale: 10 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.date, t.currency] })],
);

export const imports = pgTable("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  imported: integer("imported").notNull(),
  duplicates: integer("duplicates").notNull(),
  skipped: integer("skipped").notNull(),
  createdAt: createdAt(),
});

export const recurringSeries = pgTable(
  "recurring_series",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    merchant: text("merchant").notNull(),
    displayName: text("display_name").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    dayOfMonth: integer("day_of_month").notNull(),
    nextExpected: date("next_expected", { mode: "string" }).notNull(),
    ignored: boolean("ignored").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("recurring_user_merchant_uq").on(t.userId, t.merchant)],
);

/* ------------------------------------------------------------------ */
/* AI features (v2): Smart import drafts, cached insights, run log.    */
/* ------------------------------------------------------------------ */

export const importDrafts = pgTable(
  "import_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Display only, cut to 120 chars. */
    filename: text("filename").notNull(),
    /** "revolut_csv" | "csv" | "text" | "pdf" | "png" | "jpeg" | "webp" | "gif" */
    fileType: text("file_type").notNull(),
    fileSha256: text("file_sha256").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** "processing" | "ready" | "failed" | "committed" */
    status: text("status").notNull().default("processing"),
    /** User-facing copy, never model or stderr text. */
    error: text("error"),
    /** AI_TIMEOUT | AI_BAD_OUTPUT | AI_BUSY | AI_FAILED | NOTHING_FOUND */
    errorCode: text("error_code"),
    document: jsonb("document"),
    rows: jsonb("rows"),
    skipped: integer("skipped").notNull().default(0),
    warnings: jsonb("warnings").notNull().default(sql`'[]'::jsonb`),
    /** {imported, duplicates, skipped} once committed. */
    result: jsonb("result"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("import_drafts_user_created_idx").on(t.userId, t.createdAt.desc())],
);

export const aiInsights = pgTable(
  "ai_insights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "YYYY-MM" */
    month: text("month").notNull(),
    /** "pending" | "ready" | "failed" */
    status: text("status").notNull(),
    /** sha256 of the canonical JSON of the InsightPayload. */
    inputHash: text("input_hash").notNull(),
    content: jsonb("content"),
    errorCode: text("error_code"),
    model: text("model"),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ai_insights_user_month_uq").on(t.userId, t.month)],
);

/** One row per AI call: rate limits and ops visibility. No content. */
export const aiRuns = pgTable(
  "ai_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "extract" | "insights" | "ask" */
    task: text("task").notNull(),
    /** "ok" or an AiErrorKind */
    outcome: text("outcome").notNull(),
    durationMs: integer("duration_ms").notNull(),
    /** Pool account name. */
    account: text("account"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_runs_user_task_created_idx").on(t.userId, t.task, t.createdAt)],
);
