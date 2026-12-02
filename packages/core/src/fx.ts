import { currencyDigits } from "./money";

interface Rational {
  num: bigint;
  den: bigint;
}

/** Exact value of a decimal number or decimal string, e.g. "1.15" → 115/100. */
function toRational(value: number | string): Rational {
  const s = typeof value === "number" ? String(value) : value.trim();
  const m = s.match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) throw new Error(`Invalid rate: ${value}`);
  const frac = m[2] ?? "";
  return { num: BigInt(m[1]! + frac), den: 10n ** BigInt(frac.length) };
}

/** num/den rounded half away from zero ("half-up" on the magnitude). */
function roundHalfUp(num: bigint, den: bigint): number {
  const neg = num < 0n !== den < 0n;
  const n = num < 0n ? -num : num;
  const d = den < 0n ? -den : den;
  const q = (2n * n + d) / (2n * d);
  return Number(neg ? -q : q);
}

/**
 * Converts minor units of `from` into minor units of `to`. `rate` is how many units of
 * `from` one unit of `to` costs (USD→EUR at 1 EUR = 1.15 USD: rate 1.15).
 */
export function convert(amountMinor: number, from: string, to: string, rate: number | string): number {
  const r = toRational(rate);
  const fromScale = 10n ** BigInt(currencyDigits(from));
  const toScale = 10n ** BigInt(currencyDigits(to));
  return roundHalfUp(BigInt(amountMinor) * toScale * r.den, fromScale * r.num);
}

/**
 * Converts through EUR reference rates (`ratesPerEur[X]` = units of X per 1 EUR; EUR is
 * implicitly 1). Returns null when a needed rate is missing.
 */
export function convertViaEur(
  amountMinor: number,
  from: string,
  to: string,
  ratesPerEur: Readonly<Record<string, string | number>>,
): number | null {
  if (from === to) return amountMinor;
  const rf = from === "EUR" ? "1" : ratesPerEur[from];
  const rt = to === "EUR" ? "1" : ratesPerEur[to];
  if (rf === undefined || rt === undefined) return null;
  const a = toRational(rf);
  const b = toRational(rt);
  // from per to = (from per EUR) / (to per EUR)
  const fromScale = 10n ** BigInt(currencyDigits(from));
  const toScale = 10n ** BigInt(currencyDigits(to));
  return roundHalfUp(BigInt(amountMinor) * toScale * a.den * b.num, fromScale * a.num * b.den);
}
