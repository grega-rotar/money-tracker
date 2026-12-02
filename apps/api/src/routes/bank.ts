import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { CONSENT_DAYS, ConsentExpiredError, type BankProvider } from "../bank/provider";
import { bankSyncService, MANUAL_SYNC_INTERVAL_MS } from "../services/bank-sync";
import { encryptSecret, decryptSecret } from "../crypto";
import type { Db } from "../db/client";
import { accounts } from "../db/schema";
import { isUuid, notFound, readJson, unprocessable } from "../http";
import type { BankConnectionsRepo } from "../repos/bank-connections";
import type { AuthEnv } from "../types";

export interface BankDeps {
  db: Db;
  repo: BankConnectionsRepo;
  provider: BankProvider;
  /** 32 bytes, base64 (BANK_TOKEN_KEY). */
  tokenKey: string;
  /** Public origin, e.g. https://rovia.net; the provider redirects to <origin>/api/bank/callback. */
  publicUrl: string;
}

/** Where the callback sends the user afterwards: the app on native, the Banks screen on web. */
function returnUrl(target: string, query: string): string {
  const base = target === "native" ? "moneytracker://bank/connected" : "/settings/banks";
  return query ? `${base}?${query}` : base;
}

/** Routes that need a session. */
export function bankRoutes(deps: BankDeps) {
  const { repo, provider } = deps;
  return new Hono<AuthEnv>()
    .get("/institutions", async (c) => {
      const country = (c.req.query("country") ?? "SI").toUpperCase();
      if (!/^[A-Z]{2}$/.test(country)) return unprocessable(c, "Enter a valid country");
      return c.json({ items: await provider.listInstitutions(country) });
    })
    .get("/bank/connections", async (c) => c.json({ items: await repo.list(c.var.user.id) }))
    .post("/bank/connections", async (c) => {
      const userId = c.var.user.id;
      const body = await readJson(c);
      if (typeof body.institutionId !== "string") return unprocessable(c, "Unknown institution");
      const country = body.institutionId.split(":")[0] ?? "";
      const institution = (await provider.listInstitutions(country)).find((i) => i.id === body.institutionId);
      if (!institution) return unprocessable(c, "Unknown institution");
      const state = randomBytes(32).toString("hex");
      await repo.createPending(userId, {
        provider: provider.name,
        institutionId: institution.id,
        institutionName: institution.name,
        state,
        redirectTarget: body.platform === "native" ? "native" : "web",
      });
      const { url } = await provider.startAuth({
        institutionId: institution.id,
        state,
        redirectUrl: `${deps.publicUrl}/api/bank/callback`,
        validUntil: new Date(Date.now() + CONSENT_DAYS * 86_400_000),
      });
      return c.json({ authUrl: url });
    })
    .post("/bank/connections/:id/sync", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      const row = isUuid(id) ? await repo.getRow(userId, id) : null;
      if (!row) return notFound(c);
      if (row.status !== "active") return c.json({ error: "Bank connection is not active" }, 409);
      const elapsed = row.lastSyncedAt ? Date.now() - row.lastSyncedAt.getTime() : Infinity;
      if (elapsed < MANUAL_SYNC_INTERVAL_MS) {
        const minutes = Math.ceil((MANUAL_SYNC_INTERVAL_MS - elapsed) / 60_000);
        return c.json({ error: `Synced recently. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.` }, 429);
      }
      try {
        return c.json(await bankSyncService({ db: deps.db, bank: provider, bankTokenKey: deps.tokenKey }).syncConnection(row));
      } catch (e) {
        if (e instanceof ConsentExpiredError) {
          return c.json({ error: `${row.institutionName} connection expired. Reconnect it.` }, 409);
        }
        throw e;
      }
    })
    .delete("/bank/connections/:id", async (c) => {
      const userId = c.var.user.id;
      const id = c.req.param("id");
      const row = isUuid(id) ? await repo.getRow(userId, id) : null;
      if (!row) return notFound(c);
      if (row.sessionEnc && row.status !== "revoked") {
        await provider.revoke(decryptSecret(row.sessionEnc, deps.tokenKey));
      }
      // Transactions already synced stay; only the link to the bank ends.
      await repo.update(userId, id, { status: "revoked", sessionEnc: null });
      return c.body(null, 204);
    });
}

/** GET /bank/callback: public, the bank's redirect target. */
export function bankCallbackRoute(deps: BankDeps) {
  const { db, repo, provider } = deps;
  return new Hono().get("/bank/callback", async (c) => {
    const state = c.req.query("state");
    const conn = state ? await repo.consumeState(state) : null;
    if (!conn || conn.status !== "pending") return c.json({ error: "Invalid or expired link" }, 400);

    if (c.req.query("error")) {
      await repo.update(conn.userId, conn.id, { status: "failed" });
      return c.redirect(returnUrl(conn.redirectTarget, "error=cancelled"), 302);
    }
    const code = c.req.query("code");
    if (!code) return c.json({ error: "Invalid or expired link" }, 400);

    let auth;
    try {
      auth = await provider.completeAuth(code);
    } catch {
      await repo.update(conn.userId, conn.id, { status: "failed" });
      return c.redirect(returnUrl(conn.redirectTarget, "error=failed"), 302);
    }
    const maxValid = Date.now() + CONSENT_DAYS * 86_400_000;
    await db.transaction(async (tx) => {
      for (const a of auth.accounts) {
        await tx.insert(accounts).values({
          userId: conn.userId,
          name: `${conn.institutionName} ${a.currency} (bank)`,
          currency: a.currency,
          bankConnectionId: conn.id,
          providerAccountId: a.uid,
        });
      }
    });
    await repo.update(conn.userId, conn.id, {
      status: "active",
      sessionEnc: encryptSecret(auth.sessionId, deps.tokenKey),
      validUntil: new Date(Math.min(auth.validUntil.getTime(), maxValid)),
    });
    return c.redirect(returnUrl(conn.redirectTarget, conn.redirectTarget === "native" ? "" : "connected=1"), 302);
  });
}
