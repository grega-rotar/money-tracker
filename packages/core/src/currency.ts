import { currencyDigits } from "./money";

const FALLBACK = ["EUR", "USD", "GBP", "CHF", "JPY", "PLN", "CZK", "HUF", "SEK", "NOK", "DKK", "RON", "BGN", "CAD", "AUD"];

let known: Set<string> | null = null;
function knownCurrencies(): Set<string> {
  if (!known) {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    known = new Set(intl.supportedValuesOf ? intl.supportedValuesOf("currency") : FALLBACK);
  }
  return known;
}

/** True for an ISO-4217 currency code the runtime knows (upper case, e.g. "EUR"). */
export function isKnownCurrency(code: unknown): code is string {
  return typeof code === "string" && /^[A-Z]{3}$/.test(code) && knownCurrencies().has(code);
}

/** Currencies offered first in pickers. */
export const COMMON_CURRENCIES = ["EUR", "USD", "GBP", "CHF"] as const;

/**
 * Parses a typed amount ("12,50", "12.50", "250") into positive minor units.
 * Accepts a comma or a dot as the decimal separator. Returns null for anything else.
 */
export function parseAmount(input: string, currency: string): number | null {
  const digits = currencyDigits(currency);
  const s = input.trim();
  const m = s.match(/^(\d+)(?:[.,](\d+))?$/);
  if (!m) return null;
  const whole = m[1]!;
  const frac = m[2] ?? "";
  if (frac.length > digits) return null;
  return Number(whole) * 10 ** digits + Number(frac.padEnd(digits, "0") || "0");
}
