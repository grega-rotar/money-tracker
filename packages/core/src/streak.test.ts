import { describe, expect, it } from "vitest";
import { crossedMilestone, currentStreak, STREAK_MILESTONES } from "./streak";

describe("currentStreak", () => {
  const dates = ["2026-11-18", "2026-11-19", "2026-11-20"];

  it("counts consecutive days ending today", () => {
    expect(currentStreak(dates, "2026-11-20")).toBe(3);
  });
  it("ends yesterday when today is not logged yet", () => {
    expect(currentStreak(dates, "2026-11-21")).toBe(3);
  });
  it("is 0 once a whole day is missed", () => {
    expect(currentStreak(dates, "2026-11-22")).toBe(0);
  });
  it("is 0 with no dates", () => {
    expect(currentStreak([], "2026-11-20")).toBe(0);
  });
  it("ignores order and duplicates", () => {
    expect(currentStreak(["2026-11-20", "2026-11-18", "2026-11-20", "2026-11-19"], "2026-11-20")).toBe(3);
  });
  it("stops at a gap", () => {
    expect(currentStreak(["2026-11-17", "2026-11-19", "2026-11-20"], "2026-11-20")).toBe(2);
  });
  it("crosses month and year boundaries", () => {
    expect(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
  });
});

describe("STREAK_MILESTONES and crossedMilestone", () => {
  it("lists the milestones", () => {
    expect(STREAK_MILESTONES).toEqual([3, 7, 14, 30, 60, 100, 365]);
  });
  it("returns the milestone a step lands on, else null", () => {
    expect(crossedMilestone(2, 3)).toBe(3);
    expect(crossedMilestone(3, 3)).toBeNull();
    expect(crossedMilestone(3, 4)).toBeNull();
    expect(crossedMilestone(6, 7)).toBe(7);
  });
});
