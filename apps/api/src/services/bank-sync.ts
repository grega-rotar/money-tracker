import { withDedupeKeys } from "@money/core/revolut-csv";
import { and, eq, sql } from "drizzle-orm";
import { ConsentExpiredError, type BankProvider } from "../bank/provider";
import { decryptSecret } from "../crypto";
import type { Db } from "../db/client";
import { accounts, bankConnections, transactions } from "../db/schema";
import { categoriser } from "./categoriser";
import { fxService } from "./fx";
import { recurringService } from "./recurring";

/** Every 6 hours: at most 4 unattended calls per account per day (PSD2). */
export const SYNC_SCHEDULE = "0 */6 * * *";
/** A manual refresh is allowed once per 10 minutes. */
export const MANUAL_SYNC_INTERVAL_MS = 10 * 60_000;
/** pg advisory lock id for the scheduled job ("mtsy"). */
const SYNC_LOCK_ID = 0x6d747379;

export interface SyncDeps {
  db: Db;
  bank: BankProvider;
  bankTokenKey: string;
}

type ConnectionRow = typeof bankConnections.$inferSelect;

export function bankSyncService(deps: SyncDeps) {
  const { db, bank } = deps;
  const rules = categoriser(db);
  const recurring = recurringService(db, fxService(db));

  /**
   * Fetches booked transactions for every account of one connection. A bank row that
   * matches an existing row on account, date, amount and normalised description (the
   * CSV dedupe key) is not inserted again: a CSV or Smart import row is upgraded to source "bank" and
   * keeps its category. Throws ConsentExpiredError after marking the connection expired.
   */
  async function syncConnection(conn: ConnectionRow): Promise<{ added: number }> {
    if (!conn.sessionEnc) throw new ConsentExpiredError("No session");
    const sessionId = decryptSecret(conn.sessionEnc, deps.bankTokenKey);
    const linked = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, conn.userId), eq(accounts.bankConnectionId, conn.id)));
    const from = new Date((conn.lastSyncedAt?.getTime() ?? Date.now() - 83 * 86_400_000) - 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const categoryOf = await rules.forUser(conn.userId);

    let added = 0;
    try {
      for (const acc of linked) {
        if (!acc.providerAccountId) continue;
        const booked = (await bank.fetchTransactions(sessionId, acc.providerAccountId, from)).filter(
          (t) => t.status === "booked" && t.currency === acc.currency,
        );
        if (!booked.length) continue;
        const keyed = withDedupeKeys(
          acc.id,
          booked.map((t) => ({ ...t, completedDate: t.bookingDate })),
        );
        const inserted = await db
          .insert(transactions)
          .values(
            keyed.map((t) => {
              const categoryId = t.isExchange ? null : categoryOf(t.description);
              return {
                userId: conn.userId,
                accountId: acc.id,
                date: t.bookingDate,
                amountMinor: t.amountMinor,
                currency: t.currency,
                description: t.description,
                categoryId,
                categorySource: categoryId ? "rule" : null,
                source: "bank",
                isTransfer: t.isExchange ? 1 : 0,
                dedupeKey: t.dedupeKey,
                externalId: t.id,
              };
            }),
          )
          .onConflictDoUpdate({
            target: [transactions.accountId, transactions.dedupeKey],
            set: { source: "bank", externalId: sql`excluded.external_id` },
            setWhere: sql`${transactions.source} in ('csv', 'smart')`,
          })
          .returning({ inserted: sql<boolean>`(xmax = 0)` });
        added += inserted.filter((r) => r.inserted).length;
      }
    } catch (e) {
      if (e instanceof ConsentExpiredError) {
        await db.update(bankConnections).set({ status: "expired" }).where(eq(bankConnections.id, conn.id));
      }
      throw e;
    }
    await db.update(bankConnections).set({ lastSyncedAt: new Date() }).where(eq(bankConnections.id, conn.id));
    if (added) await recurring.refresh(conn.userId);
    return { added };
  }

  return { syncConnection };
}

/**
 * The scheduled job: syncs every active connection. A transaction-scoped advisory lock
 * makes sure only one API process runs it at a time; the others return at once.
 */
export async function runSyncJob(deps: SyncDeps): Promise<{ ran: boolean; synced: number }> {
  const client = await deps.db.$client.connect();
  try {
    await client.query("BEGIN");
    const lock = await client.query<{ ok: boolean }>("select pg_try_advisory_xact_lock($1) as ok", [SYNC_LOCK_ID]);
    if (!lock.rows[0]?.ok) {
      await client.query("ROLLBACK");
      return { ran: false, synced: 0 };
    }
    const service = bankSyncService(deps);
    const active = await deps.db.select().from(bankConnections).where(eq(bankConnections.status, "active"));
    let synced = 0;
    for (const conn of active) {
      try {
        await service.syncConnection(conn);
        synced += 1;
      } catch (e) {
        if (!(e instanceof ConsentExpiredError)) console.error("Bank sync failed", { connection: conn.id, error: String(e) });
      }
    }
    await client.query("COMMIT");
    return { ran: true, synced };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
