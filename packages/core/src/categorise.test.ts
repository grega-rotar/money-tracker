import { describe, expect, it } from "vitest";
import { BUILT_IN_RULES, categorise, matchesPattern, normaliseMerchant } from "./categorise";

describe("normaliseMerchant", () => {
  it("lowercases, drops digit runs of 4+, collapses whitespace and trims", () => {
    expect(normaliseMerchant("MERCATOR 1234 LJUBLJANA  ")).toBe("mercator ljubljana");
  });

  it("keeps short numbers", () => {
    expect(normaliseMerchant("Shop 123  Center")).toBe("shop 123 center");
  });
});

describe("categorise", () => {
  const builtIn = [
    { pattern: "bolt", category: "Transport" },
    { pattern: "bolt food", category: "Eating out" },
    { pattern: "lidl", category: "Groceries" },
  ];

  it("picks the longest matching rule", () => {
    expect(categorise("Bolt Food Ljubljana", { user: [], builtIn })).toBe("Eating out");
    expect(categorise("Bolt", { user: [], builtIn })).toBe("Transport");
  });

  it("lets user rules beat built-in rules", () => {
    expect(categorise("Lidl", { user: [{ pattern: "lidl", category: "Other" }], builtIn })).toBe("Other");
  });

  it("returns null when nothing matches", () => {
    expect(categorise("Unknown Shop d.o.o.", { user: [], builtIn: BUILT_IN_RULES })).toBeNull();
  });

  it("matches whole words only", () => {
    expect(matchesPattern(normaliseMerchant("Molly's Cafe"), "mol")).toBe(false);
    expect(matchesPattern(normaliseMerchant("MOL Ljubljana"), "mol")).toBe(true);
    expect(matchesPattern(normaliseMerchant("APPLE.COM/BILL 0800"), "apple.com/bill")).toBe(true);
    expect(matchesPattern(normaliseMerchant("Tuš Maribor"), "tuš")).toBe(true);
  });

  it("covers the built-in merchants the PRD lists", () => {
    const cases: [string, string][] = [
      ["MERCATOR 1234 LJUBLJANA", "Groceries"],
      ["Spar", "Groceries"],
      ["Hofer", "Groceries"],
      ["Tuš", "Groceries"],
      ["Eurospin", "Groceries"],
      ["Netflix.com", "Subscriptions"],
      ["Spotify", "Subscriptions"],
      ["YouTube Premium", "Subscriptions"],
      ["Disney Plus", "Subscriptions"],
      ["APPLE.COM/BILL", "Subscriptions"],
      ["OMV", "Transport"],
      ["Petrol", "Transport"],
      ["MOL", "Transport"],
      ["Uber", "Transport"],
      ["Bolt", "Transport"],
      ["Bolt Food", "Eating out"],
      ["Wolt", "Eating out"],
      ["Glovo", "Eating out"],
      ["Starbucks", "Eating out"],
      ["McDonald's", "Eating out"],
    ];
    for (const [description, category] of cases) {
      expect({ description, category: categorise(description, { user: [], builtIn: BUILT_IN_RULES }) }).toEqual({
        description,
        category,
      });
    }
  });
});
