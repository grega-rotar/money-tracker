/** Number of minor-unit digits for an ISO-4217 currency (EUR → 2, JPY → 0). */
export function currencyDigits(currency: string): number {
  return (
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/** Converts integer minor units to a major-unit number (display only, never stored). */
export function toMajor(amountMinor: number, currency: string): number {
  return amountMinor / 10 ** currencyDigits(currency);
}

/** Formats integer minor units as a localised currency string, e.g. 4250 EUR → "€42.50". */
export function formatMoney(amountMinor: number, currency: string, locale = "en-IE"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    toMajor(amountMinor, currency),
  );
}

const MINUS = "−";

/**
 * Amount for lists: "−€4.50" for outflows (a real minus sign), "+€2,500.00" for inflows.
 * Transfers keep their sign; the UI greys them instead of colouring.
 */
export function formatSignedMoney(amountMinor: number, currency: string, locale = "en-IE"): string {
  const abs = formatMoney(Math.abs(amountMinor), currency, locale);
  if (amountMinor < 0) return `${MINUS}${abs}`;
  if (amountMinor > 0) return `+${abs}`;
  return abs;
}

/** Minor units as an editable decimal string, e.g. -450 EUR → "4.50". */
export function toInputAmount(amountMinor: number, currency: string): string {
  return toMajor(Math.abs(amountMinor), currency).toFixed(currencyDigits(currency));
}
