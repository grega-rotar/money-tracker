import { describe, expect, it } from "vitest";
import { isKnownCurrency, parseAmount } from "./currency";

describe("isKnownCurrency", () => {
  it("accepts ISO-4217 codes and rejects others", () => {
    expect(isKnownCurrency("EUR")).toBe(true);
    expect(isKnownCurrency("USD")).toBe(true);
    expect(isKnownCurrency("JPY")).toBe(true);
    expect(isKnownCurrency("XYZ")).toBe(false);
    expect(isKnownCurrency("ABC")).toBe(false);
    expect(isKnownCurrency("eur")).toBe(false);
  });
});

describe("parseAmount", () => {
  it("accepts a comma or a dot as the decimal separator", () => {
    expect(parseAmount("12,50", "EUR")).toBe(1250);
    expect(parseAmount("12.50", "EUR")).toBe(1250);
    expect(parseAmount("250.00", "EUR")).toBe(25000);
    expect(parseAmount("4.5", "EUR")).toBe(450);
    expect(parseAmount("0", "EUR")).toBe(0);
    expect(parseAmount("100", "JPY")).toBe(100);
  });

  it("returns null for input that is not an amount", () => {
    expect(parseAmount("", "EUR")).toBeNull();
    expect(parseAmount("abc", "EUR")).toBeNull();
    expect(parseAmount("1.234", "EUR")).toBeNull();
    expect(parseAmount("1,2,3", "EUR")).toBeNull();
  });
});
