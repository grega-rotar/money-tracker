import { checkFile, commitEdits, confidenceOf, FILE_NOT_SUPPORTED, FILE_TOO_BIG, mainMonth, needsCheck, toReviewRows } from "./smart-import";
import type { SmartImportRow } from "./types";

const base: SmartImportRow = {
  i: 0, date: "2026-11-03", amount: -1000, currency: "EUR", description: "Lidl", merchant: "Lidl", accountId: "a",
  categoryId: "c", categorySource: "ai", confidence: 0.9, isTransfer: false, transferMatchId: null, duplicate: null,
  duplicateOfId: null, include: true,
};

describe("smart import helpers", () => {
  it("checks files by size and type", () => {
    expect(checkFile({ name: "a.pdf", size: 101 * 1024 * 1024 })).toBe(FILE_TOO_BIG);
    expect(checkFile({ name: "a.docx", size: 10 })).toBe(FILE_NOT_SUPPORTED);
    expect(checkFile({ name: "photo", mimeType: "image/jpeg" })).toBeNull();
    expect(checkFile({ name: "x.CSV" })).toBeNull();
  });

  it("buckets confidence", () => {
    expect([0.95, 0.7, 0.3].map(confidenceOf)).toEqual(["high", "medium", "low"]);
  });

  it("flags medium and low confidence, uncategorised and account-less rows, but not duplicates", () => {
    const [ok, check, unsure, nocat, noacc, dup] = toReviewRows([
      base,
      { ...base, confidence: 0.7 },
      { ...base, confidence: 0.4 },
      { ...base, categoryId: null },
      { ...base, accountId: null },
      { ...base, confidence: 0.1, duplicate: "exact" },
    ]);
    expect([ok, check, unsure, nocat, noacc, dup].map((r) => needsCheck(r!))).toEqual([false, true, true, true, true, false]);
  });

  it("sends include for every row and only the fields that changed", () => {
    const rows = toReviewRows([base, { ...base, i: 1 }]);
    rows[1] = { ...rows[1]!, include: false, description: "Lidl Center", learn: true };
    expect(commitEdits([base, { ...base, i: 1 }], rows)).toEqual([
      { i: 0, include: true },
      { i: 1, include: false, description: "Lidl Center", learn: true },
    ]);
  });

  it("finds the month most included rows fall in", () => {
    expect(mainMonth([base, { ...base, date: "2026-10-30" }, { ...base, date: "2026-11-20" }])).toBe("2026-11");
  });
});
