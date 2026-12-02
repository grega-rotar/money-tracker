import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import { AnimatedAmount } from "./AnimatedAmount";
import { BalanceHeader, spendDelta } from "./BalanceHeader";
import { CategoryGrid } from "./CategoryGrid";
import { ProgressBar } from "./ProgressBar";
import { categoryIcon } from "../lib/category-style";

const CATEGORIES = [
  { id: "c1", name: "Groceries", icon: "cart", color: "#008a17" },
  { id: "c2", name: "Eating out", icon: "restaurant", color: "#f47230" },
  { id: "c3", name: "Other", icon: "ellipsis", color: "#757575" },
];

describe("AnimatedAmount", () => {
  it("renders the final value at once when motion is off (always under Jest)", async () => {
    await render(<AnimatedAmount value={120030} currency="EUR" />);
    expect(screen.getByText("€1,200.30")).toBeOnTheScreen();
  });

  it("joins into its parent Text so the whole line stays one text node", async () => {
    await render(
      <Text>
        Spent <AnimatedAmount value={120030} currency="EUR" />
      </Text>,
    );
    expect(screen.getByText("Spent €1,200.30")).toBeOnTheScreen();
  });
});

describe("BalanceHeader", () => {
  it("renders the hero as one text node and a delta chip against last month", async () => {
    const trend = [
      { month: "2026-10", spent: 106030 },
      { month: "2026-11", spent: 120030 },
    ];
    await render(
      <BalanceHeader overline="This month" label="Spent" value={120030} currency="EUR" delta={spendDelta(trend, "2026-11", "EUR")} />,
    );
    expect(screen.getByText("Spent €1,200.30")).toBeOnTheScreen();
    expect(screen.getByText("€140.00 more than October")).toBeOnTheScreen();
  });

  it("shows no delta when the month spent the same", () => {
    expect(spendDelta([{ month: "2026-10", spent: 5 }, { month: "2026-11", spent: 5 }], "2026-11", "EUR")).toBeNull();
  });
});

describe("CategoryGrid", () => {
  it("exposes each category as a radio and picks in one tap", async () => {
    const onChange = jest.fn();
    await render(<CategoryGrid categories={CATEGORIES} value="c1" onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "Groceries" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Eating out" })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Eating out" }));
    expect(onChange).toHaveBeenCalledWith("c2");
  });

  it("shows 11 tiles plus More when there are more than 12 categories", async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}`, icon: "cart", color: "#008a17" }));
    await render(<CategoryGrid categories={many} value={null} onChange={jest.fn()} />);
    expect(screen.getAllByRole("radio")).toHaveLength(11);
    expect(screen.getByRole("button", { name: "More" })).toBeOnTheScreen();
  });
});

describe("ProgressBar", () => {
  it("keeps a static percentage width on the fill, capped at 100%", async () => {
    const view = await render(<ProgressBar percent={74} label="Transport 74%" fillTestID="fill" />);
    expect(StyleSheet.flatten(screen.getByTestId("fill").props.style).width).toBe("74%");
    await view.rerender(<ProgressBar percent={127} status="over" label="Eating out 127%" fillTestID="fill" />);
    expect(StyleSheet.flatten(screen.getByTestId("fill").props.style).width).toBe("100%");
  });
});

describe("categoryIcon", () => {
  it("maps names that Ionicons lacks", () => {
    expect(categoryIcon("ellipsis")).toBe("ellipsis-horizontal");
    expect(categoryIcon("tag")).toBe("pricetag");
    expect(categoryIcon("cart")).toBe("cart");
    expect(categoryIcon("no-such-icon")).toBe("pricetag");
  });
});
