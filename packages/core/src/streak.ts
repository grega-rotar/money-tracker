/** Streak lengths (days) that earn a celebration. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 365] as const;

/** "YYYY-MM-DD" shifted by `delta` calendar days. */
export function addDays(isoDate: string, delta: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Consecutive logged days ending today, or ending yesterday when today has nothing yet.
 * `loggedDates` and `today` are local "YYYY-MM-DD" dates; order and duplicates don't matter.
 */
export function currentStreak(loggedDates: string[], today: string): number {
  const logged = new Set(loggedDates);
  let day = logged.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (logged.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

/** The milestone the streak just reached going from `prev` to `next`, or null. */
export function crossedMilestone(prev: number, next: number): number | null {
  if (next <= prev) return null;
  return (STREAK_MILESTONES as readonly number[]).includes(next) ? next : null;
}
