export type BudgetHealth = "on-track" | "watch" | "over";

/** One budget against the month's pace. `day` is the day of the month reached (past months: `daysInMonth`). */
export interface HealthInput {
  spent: number;
  budget: number;
  day: number;
  daysInMonth: number;
}

/**
 * A budget's health against the month's pace (PRD playful redesign FR-9): `over` when spent
 * exceeds the budget, else `on-track` while the spent share is at most the elapsed share
 * of the month plus 5 points, else `watch`.
 */
export function budgetHealth({ spent, budget, day, daysInMonth }: HealthInput): BudgetHealth {
  if (spent > budget) return "over";
  if ((spent * 100) / budget <= (day * 100) / daysInMonth + 5) return "on-track";
  return "watch";
}

export type HealthTone = "mint" | "gold" | "coral";

/** `{onTrack, total, tone}` for the Home ring: coral if any is over, gold if any is watch, else mint. */
export function healthSummary(items: HealthInput[]): { onTrack: number; total: number; tone: HealthTone } {
  const states = items.map(budgetHealth);
  const onTrack = states.filter((s) => s === "on-track").length;
  const tone: HealthTone = states.includes("over") ? "coral" : states.includes("watch") ? "gold" : "mint";
  return { onTrack, total: items.length, tone };
}

const RANK: Record<BudgetHealth, number> = { over: 0, watch: 1, "on-track": 2 };

/** A new array: over first, then watch, then on-track, ties by name. */
export function sortByHealth<T extends HealthInput & { name: string }>(items: T[]): T[] {
  return items
    .map((item) => ({ item, rank: RANK[budgetHealth(item)] }))
    .sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name))
    .map((x) => x.item);
}

/** Day of the month reached for `month` ("YYYY-MM") on `today` ("YYYY-MM-DD"): past months use the whole month, future months 0. */
export function monthPace(month: string, today: string): { day: number; daysInMonth: number } {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const current = today.slice(0, 7);
  if (month < current) return { day: daysInMonth, daysInMonth };
  if (month > current) return { day: 0, daysInMonth };
  return { day: Number(today.slice(8, 10)), daysInMonth };
}
