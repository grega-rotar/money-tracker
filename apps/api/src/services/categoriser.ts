import { categorise, matchesPattern, normaliseMerchant, type MerchantRule } from "@money/core";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories, merchantRules, transactions } from "../db/schema";

/**
 * Automatic categorisation (PRD US-008). Rules resolve to the user's category ids:
 * user rules point at a category directly, built-in rules by default category name.
 */
export function categoriser(db: Db) {
  async function rulesFor(userId: string): Promise<{ user: MerchantRule[]; builtIn: MerchantRule[] }> {
    const user = await db
      .select({ pattern: merchantRules.pattern, category: merchantRules.categoryId })
      .from(merchantRules)
      .where(eq(merchantRules.userId, userId));
    const builtIn = await db
      .select({ pattern: merchantRules.pattern, category: categories.id })
      .from(merchantRules)
      .innerJoin(
        categories,
        and(eq(categories.userId, userId), sql`lower(${categories.name}) = lower(${merchantRules.categoryName})`),
      )
      .where(isNull(merchantRules.userId));
    return {
      user: user.filter((r): r is MerchantRule => r.category !== null),
      builtIn,
    };
  }

  return {
    rulesFor,

    /** The user's category id for a description, or null. */
    async categoryFor(userId: string, description: string): Promise<string | null> {
      return categorise(description, await rulesFor(userId));
    },

    /** A categorise function bound to one user's rules, for importing many rows. */
    async forUser(userId: string): Promise<(description: string) => string | null> {
      const rules = await rulesFor(userId);
      return (description) => categorise(description, rules);
    },

    /**
     * "Always categorise X as Y": creates or updates the user's rule for the merchant of
     * `description`, then categorises the user's uncategorised transactions it matches.
     * Transactions categorised by hand are never touched.
     */
    async learn(userId: string, description: string, categoryId: string): Promise<void> {
      const pattern = normaliseMerchant(description);
      if (!pattern) return;
      await db.transaction(async (tx) => {
        const updated = await tx
          .update(merchantRules)
          .set({ categoryId })
          .where(and(eq(merchantRules.userId, userId), eq(merchantRules.pattern, pattern)))
          .returning({ id: merchantRules.id });
        if (!updated.length) await tx.insert(merchantRules).values({ userId, pattern, categoryId });

        const open = await tx
          .select({ id: transactions.id, description: transactions.description })
          .from(transactions)
          .where(and(eq(transactions.userId, userId), isNull(transactions.categoryId), isNull(transactions.categorySource)));
        const ids = open.filter((t) => matchesPattern(normaliseMerchant(t.description), pattern)).map((t) => t.id);
        if (ids.length) {
          await tx
            .update(transactions)
            .set({ categoryId, categorySource: "rule" })
            .where(and(eq(transactions.userId, userId), inArray(transactions.id, ids)));
        }
      });
    },
  };
}

export type Categoriser = ReturnType<typeof categoriser>;
