import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { categories } from "../db/schema";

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
  };
}

export type CategoriesRepo = ReturnType<typeof categoriesRepo>;
