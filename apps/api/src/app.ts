import { Hono } from "hono";
import type { Auth } from "./auth";
import type { BankProvider } from "./bank/provider";
import { bankConnectionsRepo } from "./repos/bank-connections";
import { bankCallbackRoute, bankRoutes } from "./routes/bank";
import { exportRoutes } from "./routes/export";
import type { Db } from "./db/client";
import { requireSession } from "./middleware/session";
import { accountsRepo } from "./repos/accounts";
import { categoriesRepo } from "./repos/categories";
import { transactionsRepo } from "./repos/transactions";
import { accountRoutes } from "./routes/accounts";
import { categoryRoutes } from "./routes/categories";
import { healthRoutes } from "./routes/health";
import { importRoutes } from "./routes/imports";
import { meRoutes } from "./routes/me";
import { transactionRoutes } from "./routes/transactions";
import { categoriser } from "./services/categoriser";
import { fxService } from "./services/fx";
import { summaryService } from "./services/summary";
import { summaryRoutes } from "./routes/summary";
import { budgetRoutes } from "./routes/budgets";
import { budgetsService } from "./services/budgets";
import { recurringRoutes } from "./routes/recurring";
import { recurringService } from "./services/recurring";
import type { AuthEnv } from "./types";
import { aiRoutes, createAiRuntime, type AiDeps } from "./routes/ai";
import { smartImportRoutes } from "./routes/smart-import";
import { insightRoutes } from "./routes/insights";
import { smartImportService } from "./services/smart-import";
import { insightPayloadService } from "./services/insights";
import { streakRoutes } from "./routes/streak";
import { streakService } from "./services/streak";

export interface AppDeps {
  db: Db;
  auth: Auth;
  bank: BankProvider;
  /** BANK_TOKEN_KEY: encrypts provider sessions at rest. */
  bankTokenKey: string;
  /** Public origin (BETTER_AUTH_URL), used for the bank callback URL. */
  publicUrl: string;
  /**
   * AI features (Smart import, Insights). Absent = off: the AI routes still exist and
   * answer 503 AI_UNAVAILABLE, so the route table is the same in every mode.
   */
  ai?: AiDeps;
  /** The app clock (streak "today"). Tests inject a fixed one. */
  now?: () => Date;
}

export function createApp(deps: AppDeps) {
  const { db, auth } = deps;
  const app = new Hono().basePath("/api");

  // Public routes. They must be registered before the authenticated sub-app below:
  // its session middleware matches every path, and Hono runs handlers in order.
  app.route("/", healthRoutes(db));
  app.on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));
  const bankDeps = {
    db,
    repo: bankConnectionsRepo(db),
    provider: deps.bank,
    tokenKey: deps.bankTokenKey,
    publicUrl: deps.publicUrl,
  };
  app.route("/", bankCallbackRoute(bankDeps));

  // Everything below requires a Better Auth session.
  const authed = new Hono<AuthEnv>();
  authed.use("*", requireSession(auth));
  const accounts = accountsRepo(db);
  const transactions = transactionsRepo(db);
  const categories = categoriesRepo(db);
  const fx = fxService(db);
  authed.route("/", meRoutes(db));
  authed.route("/", accountRoutes(accounts));
  authed.route("/", categoryRoutes(categories));
  const rules = categoriser(db);
  authed.route("/", transactionRoutes(transactions, accounts, categories, rules, fx));
  const recurring = recurringService(db, fx);
  authed.route("/", importRoutes(db, transactions, accounts, rules, recurring));
  authed.route("/", recurringRoutes(recurring));
  authed.route("/", bankRoutes(bankDeps));
  authed.route("/", exportRoutes(db));
  const summaries = summaryService(db, fx);
  authed.route("/", summaryRoutes(summaries));
  const budgets = budgetsService(db, summaries);
  authed.route("/", budgetRoutes(budgets, categories));
  authed.route("/", streakRoutes(streakService(transactions, deps.now ?? (() => new Date()))));

  const ai = createAiRuntime(deps.ai);
  authed.route("/", aiRoutes(db, ai));
  const smartImport = smartImportService({ db, accounts, categories, categoriser: rules, recurring });
  authed.route("/", smartImportRoutes({ db, ai, service: smartImport, accounts, categories }));
  const payloads = insightPayloadService({ summary: summaries, budgets, recurring });
  authed.route("/", insightRoutes({ db, ai, payloads, categories }));
  app.route("/", authed);

  return app;
}
