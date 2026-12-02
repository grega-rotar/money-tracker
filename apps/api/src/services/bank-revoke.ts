import { and, eq, isNotNull } from "drizzle-orm";
import type { BankProvider } from "../bank/provider";
import { decryptSecret } from "../crypto";
import type { Db } from "../db/client";
import { bankConnections } from "../db/schema";

/** Revokes every live bank session of a user at the provider (before account deletion). */
export function bankRevoker(db: Db, provider: BankProvider, tokenKey: string) {
  return async (userId: string): Promise<void> => {
    const rows = await db
      .select()
      .from(bankConnections)
      .where(and(eq(bankConnections.userId, userId), isNotNull(bankConnections.sessionEnc)));
    for (const r of rows) {
      if (r.status === "revoked" || !r.sessionEnc) continue;
      await provider.revoke(decryptSecret(r.sessionEnc, tokenKey));
      await db.update(bankConnections).set({ status: "revoked", sessionEnc: null }).where(eq(bankConnections.id, r.id));
    }
  };
}
