import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mergeExtractions, pageRanges, pdfText, pdfTextChunks, TEXT_CHUNK_BYTES, TEXT_CHUNK_LINES, textChunks } from "../src/ai/chunks";

describe("chunks", () => {
  it("keeps a short file whole", () => {
    expect(textChunks("a,b\n1,2\n", true)).toEqual([{ text: "a,b\n1,2\n", part: 1, parts: 1 }]);
  });

  it("splits long CSV on line breaks, repeats the header and loses no line", () => {
    const rows = Array.from({ length: 5_000 }, (_, i) => `2026-11-01,-1.00,row ${i}\n`);
    const chunks = textChunks("Date,Amount,Description\n" + rows.join(""), true);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.text.startsWith("Date,Amount,Description\n")).toBe(true);
      expect(Buffer.byteLength(c.text)).toBeLessThanOrEqual(TEXT_CHUNK_BYTES);
      expect(c.text.split("\n").length - 2).toBeLessThanOrEqual(TEXT_CHUNK_LINES);
      expect(c.parts).toBe(chunks.length);
    }
    const body = chunks.map((c) => c.text.slice("Date,Amount,Description\n".length)).join("");
    expect(body).toBe(rows.join(""));
  });

  it("covers every page in ranges of 10", () => {
    expect(pageRanges(1)).toEqual([{ from: 1, to: 1 }]);
    expect(pageRanges(25)).toEqual([
      { from: 1, to: 10 },
      { from: 11, to: 20 },
      { from: 21, to: 25 },
    ]);
  });

  it("merges rows, skipped counts, warnings and the statement period", () => {
    const doc = { kind: "bank_statement" as const, institution: null, accountLabel: null, currency: "EUR", periodFrom: "2026-02-01", periodTo: "2026-02-28" };
    const row = { date: "2026-02-01", amountMinor: -100, currency: "EUR", description: "x", merchant: null, category: null, isTransfer: false, confidence: 1 };
    const m = mergeExtractions([
      { document: doc, rows: [row], skipped: 1, warnings: ["w"] },
      { document: { ...doc, institution: "NLB", periodFrom: "2026-01-01" }, rows: [row, row], skipped: 2, warnings: ["w", "v"] },
    ]);
    expect(m.rows).toHaveLength(3);
    expect(m.skipped).toBe(3);
    expect(m.warnings).toEqual(["w", "v"]);
    expect(m.document).toMatchObject({ institution: "NLB", periodFrom: "2026-01-01", periodTo: "2026-02-28" });
  });
});

describe("PDF text", () => {
  it("splits on page boundaries and never cuts a page that fits", () => {
    const page = (n: number) => Array.from({ length: 120 }, (_, i) => `p${n} line ${i}`).join("\n");
    const text = [1, 2, 3, 4, 5].map(page).join("\f");
    const chunks = pdfTextChunks(text);
    expect(chunks.map((c) => c.text.split("\n").length)).toEqual([240, 240, 120]);
    expect(chunks[0]!.text.startsWith("p1 line 0")).toBe(true);
    expect(chunks[1]!.text.startsWith("p3 line 0")).toBe(true);
    expect(chunks[2]!.parts).toBe(3);
  });

  it("splits a single huge page on lines", () => {
    const huge = Array.from({ length: 700 }, (_, i) => `line ${i}`).join("\n");
    const chunks = pdfTextChunks(huge);
    expect(chunks.length).toBe(3);
    expect(chunks.map((c) => c.text).join("")).toBe(huge);
  });

  it("returns pdftotext output, and null when the tool is missing or the text layer is empty", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pdftotext-"));
    const fake = join(dir, "pdftotext");
    writeFileSync(fake, `#!/bin/sh\ncat >/dev/null\nprintf '%s' "${"Statement 2026-11-01 Lidl -12.00 EUR ".repeat(10)}"\n`, { mode: 0o755 });
    const blank = join(dir, "blank");
    writeFileSync(blank, "#!/bin/sh\ncat >/dev/null\nprintf '   \\f  '\n", { mode: 0o755 });
    const bytes = new TextEncoder().encode("%PDF-1.7");
    expect(await pdfText(bytes, fake)).toContain("Lidl -12.00 EUR");
    expect(await pdfText(bytes, blank)).toBeNull();
    expect(await pdfText(bytes, join(dir, "missing"))).toBeNull();
  });
});
