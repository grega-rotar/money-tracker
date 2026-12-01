import { Hono } from "hono";
import type { Auth } from "./auth";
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
import type { AuthEnv } from "./types";

export interface AppDeps {
  db: Db;
  auth: Auth;
}

export function createApp(deps: AppDeps) {
  const { db, auth } = deps;
  const app = new Hono().basePath("/api");

  // Public routes.
  app.route("/", healthRoutes(db));
  app.on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));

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
  authed.route("/", importRoutes(db, transactions, accounts, rules));
  const summaries = summaryService(db, fx);
  authed.route("/", summaryRoutes(summaries));
  authed.route("/", budgetRoutes(budgetsService(db, summaries), categories));
  app.route("/", authed);

  return app;
}
