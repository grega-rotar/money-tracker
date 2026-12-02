import { addDays, currentStreak } from "@money/core";
import type { transactionsRepo } from "../repos/transactions";

export interface StreakJson {
  current: number;
  todayLogged: boolean;
  /** Local "YYYY-MM-DD" in the requested zone. */
  today: string;
  /** The last 7 local days, oldest first, ending today. */
  days: { date: string; logged: boolean }[];
}

const ZONES = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);

export function isKnownTimeZone(tz: string): boolean {
  return ZONES.has(tz);
}

/** "YYYY-MM-DD" of `at` in `timeZone`. */
export function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function streakService(repo: ReturnType<typeof transactionsRepo>, now: () => Date) {
  return {
    async streak(userId: string, timeZone: string): Promise<StreakJson> {
      const at = now();
      const today = localDate(at, timeZone);
      const dates = await repo.loggedDates(userId, timeZone, at);
      const logged = new Set(dates);
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i - 6);
        return { date, logged: logged.has(date) };
      });
      return { current: currentStreak(dates, today), todayLogged: logged.has(today), today, days };
    },
  };
}

export type StreakService = ReturnType<typeof streakService>;
