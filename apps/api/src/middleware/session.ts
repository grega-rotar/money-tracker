import { createMiddleware } from "hono/factory";
import type { Auth } from "../auth";
import type { AuthEnv } from "../types";

/** Rejects requests without a valid Better Auth session with 401, otherwise sets c.var.user. */
export function requireSession(auth: Auth) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Unauthorized" }, 401);
    const u = session.user as typeof session.user & { baseCurrency?: string | null };
    c.set("user", { id: u.id, email: u.email, baseCurrency: u.baseCurrency ?? "EUR" });
    await next();
  });
}
