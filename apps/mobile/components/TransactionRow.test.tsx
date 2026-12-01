import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { Transaction } from "../lib/types";
import { TransactionRow } from "./TransactionRow";

const base: Transaction = {
  id: "t1",
  accountId: "a1",
  accountName: "Revolut EUR",
  date: "2026-11-16",
  amount: -999,
  currency: "EUR",
  description: "Shop",
  categoryId: "c1",
  categoryName: "Shopping",
  categorySource: "user",
  source: "manual",
  isTransfer: false,
  transferPairId: null,
  transferAccountName: null,
  note: null,
};

describe("TransactionRow", () => {
  it("truncates an 80-character description to one line and keeps the amount whole", async () => {
    const description = "Trgovina z zelo dolgim imenom in posebnimi znaki ČŠŽ & Co. — Ljubljana Center 12";
    expect(description).toHaveLength(80);
    await render(<TransactionRow tx={{ ...base, description }} />);

    const desc = screen.getByTestId("transaction-description");
    expect(desc).toHaveTextContent(description);
    expect(desc.props.numberOfLines).toBe(1);
    expect(desc.props.ellipsizeMode).toBe("tail");

    const amount = screen.getByTestId("transaction-amount");
    expect(amount).toHaveTextContent("−€9.99");
    // The amount never shrinks, so the description gives way first.
    expect(StyleSheet.flatten(amount.props.style).flexShrink).toBe(0);
  });

  it("shows Transfer instead of a category, with the amount in grey", async () => {
    await render(<TransactionRow tx={{ ...base, description: "Exchanged to USD", amount: -20000, categoryId: null, categoryName: null, isTransfer: true }} />);
    expect(screen.getByTestId("transaction-label")).toHaveTextContent("Transfer");
    expect(StyleSheet.flatten(screen.getByTestId("transaction-amount").props.style).color).toBe("#8A8F98");
    expect(screen.queryByTestId("uncategorised-dot")).toBeNull();
  });

  it("colours income green and expenses in the default text colour", async () => {
    const view = await render(<TransactionRow tx={{ ...base, amount: 250000, description: "Salary" }} />);
    expect(StyleSheet.flatten(screen.getByTestId("transaction-amount").props.style).color).toBe("#15803D");
    expect(screen.getByTestId("transaction-amount")).toHaveTextContent("+€2,500.00");
    await view.rerender(<TransactionRow tx={base} />);
    expect(StyleSheet.flatten(screen.getByTestId("transaction-amount").props.style).color).toBe("#111418");
  });

  it("shows Uncategorised with the grey dot when categoryId is null", async () => {
    await render(<TransactionRow tx={{ ...base, description: "Market stall", amount: -1200, categoryId: null, categoryName: null }} />);
    expect(screen.getByTestId("transaction-label")).toHaveTextContent("Uncategorised");
    const dot = screen.getByTestId("uncategorised-dot");
    expect(StyleSheet.flatten(dot.props.style).backgroundColor).toBe("#8A8F98");
  });

  it("shows the USD amount with the EUR equivalent underneath", async () => {
    await render(
      <TransactionRow
        tx={{ ...base, description: "Amazon", amount: -12999, currency: "USD", baseAmount: -11303, baseCurrency: "EUR" }}
      />,
    );
    expect(screen.getByTestId("transaction-amount")).toHaveTextContent("\u2212US$129.99");
    expect(screen.getByTestId("transaction-base-amount")).toHaveTextContent("≈ \u2212€113.03");
  });

  it("shows no secondary line for EUR rows", async () => {
    await render(<TransactionRow tx={{ ...base, baseAmount: null, baseCurrency: "EUR" }} />);
    expect(screen.queryByTestId("transaction-base-amount")).toBeNull();
  });
});
