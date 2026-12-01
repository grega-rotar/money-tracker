import { describe, expect, it } from "vitest";
import { convert, convertViaEur } from "./fx";

describe("convert", () => {
  it("converts USD to EUR at 1.15, rounding half-up to the minor unit", () => {
    expect(convert(12999, "USD", "EUR", 1.15)).toBe(11303);
    expect(convert(-12999, "USD", "EUR", 1.15)).toBe(-11303);
  });

  it("handles a zero-decimal currency: ¥100 at 160 → 63 cents", () => {
    expect(convert(100, "JPY", "EUR", 160)).toBe(63);
  });

  it("rounds exact halves away from zero", () => {
    // 1 cent at rate 2 → 0.5 cent → 1 cent.
    expect(convert(1, "EUR", "USD", 2)).toBe(1);
    expect(convert(-1, "EUR", "USD", 2)).toBe(-1);
  });

  it("avoids floating point error on exact values", () => {
    // 115 USD cents at 1.15 → exactly 100 EUR cents.
    expect(convert(115, "USD", "EUR", "1.15")).toBe(100);
  });
});

describe("convertViaEur", () => {
  it("crosses through EUR rates", () => {
    expect(convertViaEur(12999, "USD", "EUR", { USD: "1.15" })).toBe(11303);
    expect(convertViaEur(10000, "EUR", "USD", { USD: "1.15" })).toBe(11500);
    expect(convertViaEur(500, "EUR", "EUR", {})).toBe(500);
    // 100 JPY → USD with 160 JPY/EUR and 1.15 USD/EUR: 100/160*1.15 = 0.71875 USD → 72 cents.
    expect(convertViaEur(100, "JPY", "USD", { JPY: "160", USD: "1.15" })).toBe(72);
  });

  it("returns null when a rate is missing", () => {
    expect(convertViaEur(100, "GBP", "EUR", { USD: "1.15" })).toBeNull();
  });
});
