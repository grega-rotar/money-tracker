import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories, transactions } from "../db/schema";

export interface CategoryJson {
  id: string;
  name: string;
  icon: string;
  color: string;
}

const columns = { id: categories.id, name: categories.name, icon: categories.icon, color: categories.color };

/** Categories of one user. Every function takes the userId first. */
export function categoriesRepo(db: Db) {
  return {
    async list(userId: string): Promise<CategoryJson[]> {
      return db
        .select(columns)
        .from(categories)
        .where(eq(categories.userId, userId))
        .orderBy(asc(categories.createdAt), asc(categories.name));
    },

    async get(userId: string, id: string): Promise<CategoryJson | null> {
      const [row] = await db
        .select(columns)
        .from(categories)
        .where(and(eq(categories.userId, userId), eq(categories.id, id)));
      return row ?? null;
    },

    /** Case-insensitive name lookup, optionally ignoring one category (for renames). */
    async nameTaken(userId: string, name: string, exceptId?: string): Promise<boolean> {
      const where = [eq(categories.userId, userId), sql`lower(${categories.name}) = lower(${name})`];
      if (exceptId) where.push(ne(categories.id, exceptId));
      const [row] = await db.select({ id: categories.id }).from(categories).where(and(...where)).limit(1);
      return Boolean(row);
    },

    async create(userId: string, c: { name: string; icon?: string; color?: string }): Promise<CategoryJson> {
      const [row] = await db
        .insert(categories)
        .values({ userId, name: c.name, ...(c.icon ? { icon: c.icon } : {}), ...(c.color ? { color: c.color } : {}) })
        .returning(columns);
      return row!;
    },

    async update(userId: string, id: string, c: { name?: string; icon?: string; color?: string }): Promise<CategoryJson | null> {
      const [row] = await db
        .update(categories)
        .set(c)
        .where(and(eq(categories.userId, userId), eq(categories.id, id)))
        .returning(columns);
      return row ?? null;
    },

    /**
     * Deletes a category. Its transactions become uncategorised (category_source reset so
     * rules may categorise them again); its merchant rules and budgets go via ON DELETE CASCADE.
     */
    async remove(userId: string, id: string): Promise<boolean> {
      return db.transaction(async (tx) => {
        await tx
          .update(transactions)
          .set({ categoryId: null, categorySource: null })
          .where(and(eq(transactions.userId, userId), eq(transactions.categoryId, id)));
        const deleted = await tx
          .delete(categories)
          .where(and(eq(categories.userId, userId), eq(categories.id, id)))
          .returning({ id: categories.id });
        return deleted.length > 0;
      });
    },
  };
}

export type CategoriesRepo = ReturnType<typeof categoriesRepo>;
