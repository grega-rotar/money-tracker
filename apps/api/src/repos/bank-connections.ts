import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { bankConnections } from "../db/schema";

export interface BankConnectionJson {
  id: string;
  institutionId: string;
  institutionName: string;
  status: string;
  validUntil: Date | null;
  lastSyncedAt: Date | null;
}

const publicColumns = {
  id: bankConnections.id,
  institutionId: bankConnections.institutionId,
  institutionName: bankConnections.institutionName,
  status: bankConnections.status,
  validUntil: bankConnections.validUntil,
  lastSyncedAt: bankConnections.lastSyncedAt,
};

/** Bank connections of one user. Every function takes the userId first. */
export function bankConnectionsRepo(db: Db) {
  return {
    async list(userId: string): Promise<BankConnectionJson[]> {
      return db.select(publicColumns).from(bankConnections).where(eq(bankConnections.userId, userId)).orderBy(desc(bankConnections.createdAt));
    },

    /** Full row, including the encrypted session (server use only). */
    async getRow(userId: string, id: string) {
      const [row] = await db
        .select()
        .from(bankConnections)
        .where(and(eq(bankConnections.userId, userId), eq(bankConnections.id, id)));
      return row ?? null;
    },

    async createPending(
      userId: string,
      c: { provider: string; institutionId: string; institutionName: string; state: string; redirectTarget: string },
    ) {
      const [row] = await db.insert(bankConnections).values({ userId, status: "pending", ...c }).returning();
      return row!;
    },

    async update(userId: string, id: string, set: Partial<typeof bankConnections.$inferInsert>) {
      await db.update(bankConnections).set(set).where(and(eq(bankConnections.userId, userId), eq(bankConnections.id, id)));
    },

    /**
     * The OAuth-style callback is not signed in: it finds the connection by its state and
     * consumes the state atomically, so each state works exactly once.
     */
    async consumeState(state: string) {
      const [row] = await db
        .update(bankConnections)
        .set({ stateUsedAt: new Date() })
        .where(and(eq(bankConnections.state, state), isNull(bankConnections.stateUsedAt)))
        .returning();
      return row ?? null;
    },
  };
}

export type BankConnectionsRepo = ReturnType<typeof bankConnectionsRepo>;
