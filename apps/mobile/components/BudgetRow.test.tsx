import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { BudgetLine } from "../lib/types";
import { BudgetRow } from "./BudgetRow";

const line = (b: Partial<BudgetLine>): BudgetLine => ({
  categoryId: "c",
  name: "Groceries",
  color: "#008a17",
  fromMonth: "2026-11",
  budget: 30000,
  spent: 24000,
  remaining: 6000,
  percent: 80,
  status: "ok",
  ...b,
});

describe("BudgetRow", () => {
  it("renders Groceries with its progress bar at 80%", async () => {
    await render(<BudgetRow line={line({})} currency="EUR" />);
    expect(StyleSheet.flatten(screen.getByTestId("budget-bar-fill").props.style).width).toBe("80%");
    expect(screen.getByText("€240.00 of €300.00")).toBeOnTheScreen();
    expect(screen.getByText("€60.00 left")).toBeOnTheScreen();
  });

  it("shows Eating out with the red label €16.00 over and a full bar", async () => {
    await render(
      <BudgetRow line={line({ name: "Eating out", budget: 6000, spent: 7600, remaining: -1600, percent: 127, status: "over" })} currency="EUR" />,
    );
    const label = screen.getByText("€16.00 over");
    expect(StyleSheet.flatten(label.props.style).color).toBe("#C62828");
    expect(StyleSheet.flatten(screen.getByTestId("budget-bar-fill").props.style).width).toBe("100%");
  });

  it("shows €74.30 of €100.00 and a 74% bar for Transport", async () => {
    await render(
      <BudgetRow line={line({ name: "Transport", budget: 10000, spent: 7430, remaining: 2570, percent: 74, status: "ok" })} currency="EUR" />,
    );
    expect(screen.getByText("€74.30 of €100.00")).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId("budget-bar-fill").props.style).width).toBe("74%");
  });
});
