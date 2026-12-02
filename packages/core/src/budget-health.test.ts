import { describe, expect, it } from "vitest";
import { budgetHealth, healthSummary, monthPace, sortByHealth } from "./budget-health";

describe("budgetHealth", () => {
  it.each([
    [24000, 30000, 30, 30, "on-track"],
    [24000, 30000, 10, 30, "watch"],
    [7600, 6000, 30, 30, "over"],
    [6100, 6000, 30, 30, "over"],
    [6000, 6000, 30, 30, "on-track"],
    [0, 6000, 1, 30, "on-track"],
  ] as const)("(%i, %i, %i, %i) → %s", (spent, budget, day, daysInMonth, expected) => {
    expect(budgetHealth({ spent, budget, day, daysInMonth })).toBe(expected);
  });
});

describe("healthSummary", () => {
  it("counts on-track budgets and turns coral when any is over", () => {
    expect(
      healthSummary([
        { spent: 24000, budget: 30000, day: 30, daysInMonth: 30 },
        { spent: 7600, budget: 6000, day: 30, daysInMonth: 30 },
      ]),
    ).toEqual({ onTrack: 1, total: 2, tone: "coral" });
  });

  it("is mint with no budgets", () => {
    expect(healthSummary([])).toEqual({ onTrack: 0, total: 0, tone: "mint" });
  });

  it("is mint when all are on track and gold when one is watch and none over", () => {
    const ok = { spent: 1000, budget: 30000, day: 15, daysInMonth: 30 };
    const watch = { spent: 24000, budget: 30000, day: 10, daysInMonth: 30 };
    expect(healthSummary([ok, ok])).toEqual({ onTrack: 2, total: 2, tone: "mint" });
    expect(healthSummary([ok, watch])).toEqual({ onTrack: 1, total: 2, tone: "gold" });
  });
});

describe("sortByHealth", () => {
  it("orders over, then watch, then on-track, then by name", () => {
    const at = (name: string, spent: number) => ({ name, spent, budget: 10000, day: 10, daysInMonth: 30 });
    const items = [
      at("Transport", 1000), // on-track
      at("Eating out", 12000), // over
      at("Groceries", 6000), // watch
      at("Books", 500), // on-track
      at("Clothes", 10500), // over
    ];
    expect(sortByHealth(items).map((i) => i.name)).toEqual(["Clothes", "Eating out", "Groceries", "Books", "Transport"]);
    // Does not mutate its input.
    expect(items[0]!.name).toBe("Transport");
  });
});

describe("monthPace", () => {
  it("uses the full month for past months, today's day for the current one and 0 for future ones", () => {
    expect(monthPace("2026-11", "2026-12-02")).toEqual({ day: 30, daysInMonth: 30 });
    expect(monthPace("2026-12", "2026-12-02")).toEqual({ day: 2, daysInMonth: 31 });
    expect(monthPace("2027-01", "2026-12-02")).toEqual({ day: 0, daysInMonth: 31 });
    expect(monthPace("2028-02", "2028-03-01")).toEqual({ day: 29, daysInMonth: 29 });
  });
});
