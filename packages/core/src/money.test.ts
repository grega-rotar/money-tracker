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

describe("formatSignedMoney", () => {
  it("uses a real minus sign for outflows and a plus for inflows", async () => {
    const { formatSignedMoney } = await import("./money");
    expect(formatSignedMoney(-450, "EUR")).toBe("−€4.50");
    expect(formatSignedMoney(250000, "EUR")).toBe("+€2,500.00");
    expect(formatSignedMoney(-12999, "USD")).toBe("−US$129.99");
  });
});
