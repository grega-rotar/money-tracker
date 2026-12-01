import { describe, expect, it } from "vitest";
import { formatMoney } from "./money";

describe("formatMoney", () => {
  it("formats positive EUR amounts from minor units", () => {
    expect(formatMoney(4250, "EUR", "en-IE")).toBe("€42.50");
  });

  it("formats negative USD amounts with a leading minus", () => {
    expect(formatMoney(-12999, "USD", "en-IE")).toBe("-US$129.99");
  });

  it("formats zero", () => {
    expect(formatMoney(0, "EUR", "en-IE")).toBe("€0.00");
  });
});
