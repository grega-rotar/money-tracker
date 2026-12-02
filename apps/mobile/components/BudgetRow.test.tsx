import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { palette } from "../lib/theme";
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

  describe("health badge (UI-011)", () => {
    const hidden = { includeHiddenElements: true } as const;
    const NOV = { day: 30, daysInMonth: 30 };

    it("Ana's November Groceries (past month) is On track in the income tone", async () => {
      await render(<BudgetRow line={line({})} currency="EUR" pace={NOV} />);
      const badge = screen.getByTestId("budget-health");
      expect(within(badge).getByText("On track")).toBeOnTheScreen();
      expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(palette.light.incomeSoft);
      expect(StyleSheet.flatten(within(badge).getByText("On track").props.style).color).toBe(palette.light.incomeText);
    });

    it("Ana's November Eating out is Over in the danger tone, keeping the #C62828 label", async () => {
      await render(
        <BudgetRow line={line({ name: "Eating out", budget: 6000, spent: 7600, remaining: -1600, percent: 127, status: "over" })} currency="EUR" pace={NOV} />,
      );
      const badge = screen.getByTestId("budget-health");
      expect(within(badge).getByText("Over")).toBeOnTheScreen();
      expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(palette.light.dangerSoft);
      expect(StyleSheet.flatten(within(badge).getByText("Over").props.style).color).toBe("#C62828");
      expect(StyleSheet.flatten(screen.getByText("€16.00 over").props.style).color).toBe("#C62828");
    });

    it("mid-month 80% spent is Watch in the warning tone", async () => {
      await render(<BudgetRow line={line({})} currency="EUR" pace={{ day: 15, daysInMonth: 30 }} />);
      const badge = screen.getByTestId("budget-health");
      expect(within(badge).getByText("Watch")).toBeOnTheScreen();
      expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(palette.light.warningSoft);
    });

    it("without a pace treats the month as complete", async () => {
      await render(<BudgetRow line={line({})} currency="EUR" />);
      expect(within(screen.getByTestId("budget-health")).getByText("On track")).toBeOnTheScreen();
    });

    it("passes the pace tick to the bar only when asked", async () => {
      const view = await render(<BudgetRow line={line({})} currency="EUR" pace={{ day: 15, daysInMonth: 31 }} />);
      expect(screen.queryByTestId("budget-pace-tick", hidden)).toBeNull();
      await view.rerender(<BudgetRow line={line({})} currency="EUR" pace={{ day: 15, daysInMonth: 31 }} paceTick />);
      expect(StyleSheet.flatten(screen.getByTestId("budget-pace-tick", hidden).props.style).left).toBe("48.38709677419355%");
    });
  });
});
