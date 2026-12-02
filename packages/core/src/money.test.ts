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

describe("decimalToMinor", () => {
  it("converts signed decimal strings to minor units", async () => {
    const { decimalToMinor } = await import("./money");
    expect(decimalToMinor("-42.50", "EUR")).toBe(-4250);
    expect(decimalToMinor("7", "EUR")).toBe(700);
    expect(decimalToMinor("+0.5", "EUR")).toBe(50);
  });

  it("rejects more fraction digits than the currency has", async () => {
    const { decimalToMinor } = await import("./money");
    expect(decimalToMinor("1.234", "EUR")).toBeNull();
    expect(decimalToMinor("1.5", "JPY")).toBeNull();
  });

  it("uses the currency's digits: JPY has none", async () => {
    const { decimalToMinor } = await import("./money");
    expect(decimalToMinor("1200", "JPY")).toBe(1200);
  });

  it("rejects exponents, empty strings and other text", async () => {
    const { decimalToMinor } = await import("./money");
    expect(decimalToMinor("1e3", "EUR")).toBeNull();
    expect(decimalToMinor("", "EUR")).toBeNull();
    expect(decimalToMinor("12,50", "EUR")).toBeNull();
    expect(decimalToMinor("1.", "EUR")).toBeNull();
    expect(decimalToMinor("99999999999999999999", "EUR")).toBeNull();
  });
});
