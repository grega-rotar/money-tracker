import { DEFAULT_CATEGORIES } from "@money/core";

/**
 * Rows for the 11 default categories. Their created_at values are 1 ms apart so the
 * list keeps the PRD order (categories are listed by creation time).
 */
export function defaultCategoryRows(userId: string) {
  const start = Date.now();
  return DEFAULT_CATEGORIES.map((c, i) => ({ ...c, userId, createdAt: new Date(start + i) }));
}
