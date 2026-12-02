import { fireEvent, screen } from "@testing-library/react-native";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import BudgetsScreen from "./budgets";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ month: "2026-11" }),
}));

const hidden = { includeHiddenElements: true } as const;
const CATEGORIES = [
  { id: "c-groceries", name: "Groceries", color: "#008a17", icon: "cart" },
  { id: "c-eating", name: "Eating out", color: "#f47230", icon: "restaurant" },
];
// Ana's two November budgets from the dev seed.
const BUDGETS = {
  currency: "EUR",
  items: [
    { categoryId: "c-groceries", name: "Groceries", color: "#008a17", fromMonth: "2026-11", budget: 30000, spent: 24000, remaining: 6000, percent: 80, status: "warning" },
    { categoryId: "c-eating", name: "Eating out", color: "#f47230", fromMonth: "2026-11", budget: 6000, spent: 7600, remaining: -1600, percent: 127, status: "over" },
  ],
};

describe("Budgets tab states", () => {
  it("with no budgets shows Clink sleepy and the existing copy", async () => {
    mockFetch({
      "GET /api/budgets": { status: 200, body: { currency: "EUR", items: [] } },
      "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
    });
    await renderWithClient(<BudgetsScreen />);
    expect(await screen.findByText("No budgets yet")).toBeOnTheScreen();
    expect(screen.getByText("Pick a category and how much you want to spend on it each month.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-sleepy", hidden)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Set a budget" })).toHaveLength(1);
  });

  it("on a load error shows Clink oops 96 and Couldn't load budgets.; Retry loads the rows", async () => {
    let fail = true;
    mockFetch({
      "GET /api/budgets": () => (fail ? { status: 500, body: { error: "boom" } } : { status: 200, body: BUDGETS }),
      "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
    });
    await renderWithClient(<BudgetsScreen />);
    expect(await screen.findByText("Couldn't load budgets.")).toBeOnTheScreen();
    expect(screen.getByTestId("clink-oops", hidden).props.style).toEqual(expect.arrayContaining([{ width: 96, height: 96 }]));
    fail = false;
    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findAllByTestId("budget-row")).toHaveLength(2);
    expect(screen.queryAllByTestId("clink-oops", hidden)).toHaveLength(0);
  });
});
