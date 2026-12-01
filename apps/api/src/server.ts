import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { createDb } from "./db/client";
import { runMigrations } from "./db/migrate";
import { env } from "./env";

const db = createDb(env.databaseUrl);
await runMigrations(db);

const auth = createAuth({
  db,
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,
  extraTrustedOrigins: env.extraTrustedOrigins,
});

const app = createApp({ db, auth });
serve({ fetch: app.fetch, port: env.port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
