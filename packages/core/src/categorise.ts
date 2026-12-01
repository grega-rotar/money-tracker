export interface MerchantRule<C = string> {
  /** A normalised merchant fragment, e.g. "bolt food". */
  pattern: string;
  category: C;
}

/** Lowercases, removes digit runs of 4 or more, collapses whitespace and trims. */
export function normaliseMerchant(description: string): string {
  return description.toLowerCase().replace(/\d{4,}/g, " ").replace(/\s+/g, " ").trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when `pattern` appears in the normalised text as whole words. */
export function matchesPattern(normalised: string, pattern: string): boolean {
  const p = normaliseMerchant(pattern);
  if (!p) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(p)}(?![\\p{L}\\p{N}])`, "u").test(normalised);
}

function longestMatch<C>(normalised: string, rules: readonly MerchantRule<C>[]): MerchantRule<C> | null {
  let best: MerchantRule<C> | null = null;
  for (const r of rules) {
    if (matchesPattern(normalised, r.pattern) && (!best || r.pattern.length > best.pattern.length)) best = r;
  }
  return best;
}

/**
 * The category for a description: user rules first, then built-in rules; within each
 * set the longest matching pattern wins. Null when nothing matches.
 */
export function categorise<C = string>(
  description: string,
  rules: { user: readonly MerchantRule<C>[]; builtIn: readonly MerchantRule<C>[] },
): C | null {
  const n = normaliseMerchant(description);
  return (longestMatch(n, rules.user) ?? longestMatch(n, rules.builtIn))?.category ?? null;
}

/** Built-in rules shared by every user. Categories are default category names. */
export const BUILT_IN_RULES: readonly MerchantRule[] = [
  ...["mercator", "spar", "lidl", "hofer", "tuš", "eurospin"].map((pattern) => ({ pattern, category: "Groceries" })),
  ...["netflix", "spotify", "youtube premium", "disney plus", "apple.com/bill"].map((pattern) => ({
    pattern,
    category: "Subscriptions",
  })),
  ...["omv", "petrol", "mol", "uber", "bolt"].map((pattern) => ({ pattern, category: "Transport" })),
  ...["bolt food", "wolt", "glovo", "starbucks", "mcdonald"].map((pattern) => ({ pattern, category: "Eating out" })),
];
