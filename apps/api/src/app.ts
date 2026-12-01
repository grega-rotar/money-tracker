import { Hono } from "hono";
import type { Db } from "./db/client";
import { healthRoutes } from "./routes/health";

export interface AppDeps {
  db: Db;
}

export function createApp(deps: AppDeps) {
  const app = new Hono().basePath("/api");
  app.route("/", healthRoutes(deps.db));
  return app;
}
