import { Hono } from "hono";
import type { Auth } from "./auth";
import type { Db } from "./db/client";
import { requireSession } from "./middleware/session";
import { healthRoutes } from "./routes/health";
import { meRoutes } from "./routes/me";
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
  authed.route("/", meRoutes());
  app.route("/", authed);

  return app;
}
