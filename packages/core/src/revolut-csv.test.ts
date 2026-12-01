import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { dedupeKey, parseRevolutCsv, RevolutCsvError, selectImportable, withDedupeKeys } from "./revolut-csv";

const fixture = readFileSync(new URL("../fixtures/revolut-2026-11.csv", import.meta.url), "utf8");
const HEADER = "Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance";

describe("parseRevolutCsv", () => {
  it("returns the fixture's 8 rows with the parsed fields", () => {
    const rows = parseRevolutCsv(fixture);
    expect(rows).toHaveLength(8);
    for (const r of rows) {
      expect(Object.keys(r)).toEqual(
        expect.arrayContaining(["type", "completedDate", "description", "amountMinor", "feeMinor", "currency", "state"]),
      );
    }
    expect(rows[0]).toMatchObject({
      type: "CARD_PAYMENT",
      completedDate: "2026-11-03",
      description: "Mercator",
      amountMinor: -4250,
      feeMinor: 0,
      currency: "EUR",
      state: "COMPLETED",
    });
  });

  it("adds the fee to the outflow: -50.00 with a 1.00 fee → -5100", () => {
    const atm = parseRevolutCsv(fixture).find((r) => r.type === "ATM")!;
    expect(atm.feeMinor).toBe(100);
    expect(atm.amountMinor).toBe(-5100);
  });

  it("throws RevolutCsvError for a missing column", () => {
    const noCurrency = fixture
      .split("\n")
      .map((line) => line.split(",").filter((_, i) => i !== 7).join(","))
      .join("\n");
    expect(() => parseRevolutCsv(noCurrency)).toThrow(RevolutCsvError);
    expect(() => parseRevolutCsv(noCurrency)).toThrow("Missing column: Currency");
  });

  it("handles quoted fields, CRLF line endings and a byte-order mark", () => {
    const csv = `﻿${HEADER}\r\nCARD_PAYMENT,Current,2026-11-02 10:15:00,2026-11-03 09:00:00,"Trgovina ""Pri Ani"", d.o.o.",-1.00,0.00,EUR,COMPLETED,1.00\r\n`;
    const [row] = parseRevolutCsv(csv);
    expect(row!.description).toBe('Trgovina "Pri Ani", d.o.o.');
    expect(row!.amountMinor).toBe(-100);
  });
});

describe("selectImportable", () => {
  it("skips PENDING and REVERTED rows and marks EXCHANGE rows as transfers", () => {
    const { rows, skipped } = selectImportable(parseRevolutCsv(fixture));
    expect(rows).toHaveLength(6);
    expect(skipped).toBe(2);
    expect(rows.every((r) => r.state === "COMPLETED")).toBe(true);
    expect(rows.filter((r) => r.isTransfer).map((r) => r.description)).toEqual(["Exchanged to USD"]);
  });
});

describe("dedupeKey", () => {
  it("is sha256(accountId|completedDate|amountMinor|normalisedDescription|n)", () => {
    const row = { completedDate: "2026-11-03", amountMinor: -4250, description: "MERCATOR 1234 Ljubljana" };
    const expected = createHash("sha256").update("acc-1|2026-11-03|-4250|mercator ljubljana|0").digest("hex");
    expect(dedupeKey("acc-1", row, 0)).toBe(expected);
  });

  it("numbers identical rows in one file, so two genuine identical coffees both import", () => {
    const coffee = `CARD_PAYMENT,Current,2026-11-05 08:00:00,2026-11-05 08:01:00,Coffee,-2.50,0.00,EUR,COMPLETED,1.00`;
    const { rows } = selectImportable(parseRevolutCsv(`${HEADER}\n${coffee}\n${coffee}\n`));
    const keyed = withDedupeKeys("acc-1", rows);
    expect(keyed).toHaveLength(2);
    expect(keyed[0]!.dedupeKey).not.toBe(keyed[1]!.dedupeKey);
    expect(keyed[0]!.dedupeKey).toBe(dedupeKey("acc-1", rows[0]!, 0));
    expect(keyed[1]!.dedupeKey).toBe(dedupeKey("acc-1", rows[1]!, 1));
  });
});
