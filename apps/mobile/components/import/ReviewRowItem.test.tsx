import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { toReviewRows, type ReviewRow } from "../../lib/smart-import";
import { palette } from "../../lib/theme";
import type { Category, SmartImportRow } from "../../lib/types";
import { RowEditorSheet } from "./RowEditorSheet";
import { ReviewRowItem } from "./ReviewRowItem";

const c = palette.light;
const CATEGORIES: Category[] = [
  { id: "c-ent", name: "Entertainment", icon: "film", color: "#8e44ad" },
  { id: "c-eat", name: "Eating out", icon: "restaurant", color: "#EF6C00" },
] as Category[];
const ACCOUNTS = [{ id: "acc-eur", name: "Revolut EUR", currency: "EUR", openingBalance: 0, balance: 0, bankConnectionId: null }];

function draftRow(over: Partial<SmartImportRow> = {}): ReviewRow {
  return toReviewRows([
    {
      i: 0,
      date: "2026-11-25",
      amount: -3500,
      currency: "EUR",
      description: "Kino Dvor",
      merchant: null,
      accountId: "acc-eur",
      categoryId: "c-ent",
      categorySource: "ai",
      confidence: 0.9,
      isTransfer: false,
      transferMatchId: null,
      duplicate: null,
      duplicateOfId: null,
      include: true,
      ...over,
    },
  ])[0];
}

/** The review list's wiring: the row plus its editor, with local state. */
function Harness({ initial }: { initial: ReviewRow }) {
  const [row, setRow] = useState(initial);
  const [editing, setEditing] = useState<ReviewRow | null>(null);
  return (
    <>
      <ReviewRowItem
        row={row}
        index={0}
        category={CATEGORIES.find((x) => x.id === row.categoryId)}
        onToggle={() => undefined}
        onEdit={() => setEditing(row)}
        onPickCategory={() => undefined}
      />
      <RowEditorSheet
        row={editing}
        categories={CATEGORIES}
        accounts={ACCOUNTS}
        onClose={() => setEditing(null)}
        onSave={(r) => {
          setRow(r);
          setEditing(null);
        }}
      />
    </>
  );
}

const chip = (name: string) => screen.getByRole("button", { name: `Category ${name}. Change` });

describe("ReviewRowItem AI suggested state", () => {
  it("draws a 1.5 px dashed ai border on a category the AI suggested", async () => {
    await render(<Harness initial={draftRow()} />);
    expect(screen.getByTestId("ai-suggested-chip")).toBe(chip("Entertainment"));
    expect(StyleSheet.flatten(chip("Entertainment").props.style)).toMatchObject({ borderWidth: 1.5, borderStyle: "dashed", borderColor: c.ai });
  });

  it("draws a solid outline border on a rule category, without the testID", async () => {
    await render(<Harness initial={draftRow({ categorySource: "rule" })} />);
    expect(screen.queryByTestId("ai-suggested-chip")).toBeNull();
    expect(StyleSheet.flatten(chip("Entertainment").props.style)).toMatchObject({ borderWidth: 1.5, borderStyle: "solid", borderColor: c.outline });
  });

  it("clears the local categorySource when the category is edited in RowEditorSheet", async () => {
    await render(<Harness initial={draftRow()} />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit Kino Dvor" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Eating out" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByTestId("row-editor")).toBeNull();
    expect(screen.queryByTestId("ai-suggested-chip")).toBeNull();
    expect(StyleSheet.flatten(chip("Eating out").props.style)).toMatchObject({ borderStyle: "solid", borderColor: c.outline });
  });

  it("keeps the AI state when the editor saves without a category change", async () => {
    await render(<Harness initial={draftRow()} />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit Kino Dvor" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Done" }));
    expect(screen.getByTestId("ai-suggested-chip")).toBe(chip("Entertainment"));
  });
});
