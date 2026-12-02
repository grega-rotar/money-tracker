import { fireEvent, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { StyleSheet } from "react-native";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import BudgetsScreen from "./budgets";

let mockMonth = "2026-11";
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({ month: mockMonth }),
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

describe("Budgets health (UI-011)", () => {
  beforeEach(() => {
    mockMonth = "2026-11";
    jest.mocked(Haptics.notificationAsync).mockClear();
  });
  afterEach(() => jest.useRealTimers());

  const routes = (budgets: unknown = BUDGETS) => ({
    "GET /api/budgets": { status: 200, body: budgets },
    "GET /api/categories": { status: 200, body: { items: CATEGORIES } },
  });

  it("Ana November: two rows with On track / Over badges, the static widths and the €44.00 left hero", async () => {
    mockFetch(routes());
    await renderWithClient(<BudgetsScreen />);
    const rows = await screen.findAllByTestId("budget-row");
    expect(rows).toHaveLength(2);
    expect(screen.getAllByTestId("budget-health").map((b) => within(b).getByText(/./).props.children)).toEqual(["On track", "Over"]);
    expect(StyleSheet.flatten(within(rows[0]!).getByTestId("budget-bar-fill").props.style).width).toBe("80%");
    expect(StyleSheet.flatten(within(rows[1]!).getByTestId("budget-bar-fill").props.style).width).toBe("100%");
    expect(screen.getByText("€44.00 left")).toBeOnTheScreen();
    // A past month: no pace tick anywhere.
    expect(screen.queryAllByTestId("budget-pace-tick", hidden)).toHaveLength(0);
  });

  it("shows the worried strip above By category with Clink worried 56 and the first over budget", async () => {
    mockFetch(routes());
    await renderWithClient(<BudgetsScreen />);
    const strip = await screen.findByTestId("budget-worried");
    expect(within(strip).getByText("Eating out is €16.00 over.")).toBeOnTheScreen();
    const clink = within(strip).getByTestId("clink-worried", hidden);
    expect(clink.props.style).toEqual(expect.arrayContaining([{ width: 56, height: 56 }]));
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf("budget-worried")).toBeGreaterThan(-1);
    expect(tree.indexOf("budget-worried")).toBeLessThan(tree.indexOf("By category"));
  });

  it("names the first over budget in sortByHealth order (ties by name)", async () => {
    mockFetch(
      routes({
        currency: "EUR",
        items: [
          { ...BUDGETS.items[1], categoryId: "c-z", name: "Zoo", spent: 9000, remaining: -3000, percent: 150 },
          ...BUDGETS.items,
        ],
      }),
    );
    await renderWithClient(<BudgetsScreen />);
    expect(within(await screen.findByTestId("budget-worried")).getByText("Eating out is €16.00 over.")).toBeOnTheScreen();
  });

  it("renders no strip when no budget is over", async () => {
    mockFetch(routes({ currency: "EUR", items: [BUDGETS.items[0]] }));
    await renderWithClient(<BudgetsScreen />);
    expect(await screen.findAllByTestId("budget-row")).toHaveLength(1);
    expect(screen.queryByTestId("budget-worried")).toBeNull();
  });

  it("current month 2026-12 on 2026-12-15: each row has a pace tick at 15/31", async () => {
    jest.useFakeTimers({
      now: new Date("2026-12-15T12:00:00Z"),
      doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate", "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame", "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "performance", "hrtime"],
    });
    mockMonth = "2026-12";
    mockFetch(routes({ currency: "EUR", items: BUDGETS.items.map((b) => ({ ...b, fromMonth: "2026-11" })) }));
    await renderWithClient(<BudgetsScreen />);
    expect(await screen.findAllByTestId("budget-row")).toHaveLength(2);
    const ticks = screen.getAllByTestId("budget-pace-tick", hidden);
    expect(ticks).toHaveLength(2);
    for (const t of ticks) expect(StyleSheet.flatten(t.props.style).left).toBe("48.38709677419355%");
    // Mid-month 80% spent is ahead of pace.
    expect(screen.getAllByTestId("budget-health").map((b) => within(b).getByText(/./).props.children)).toEqual(["Watch", "Over"]);
  });

  async function openSheetFor(name: string, value: string) {
    await fireEvent.press(await screen.findByTestId("budgets-set-button"));
    await fireEvent.press(screen.getByRole("radio", { name }));
    await fireEvent.changeText(screen.getByLabelText("Monthly budget"), value);
    await fireEvent.press(screen.getByRole("button", { name: "Save budget" }));
  }

  it("saving a budget plays the success haptic and toasts Budget saved", async () => {
    const calls = mockFetch({ ...routes(), "PUT /api/budgets": { status: 200, body: {} } });
    await renderWithClient(<BudgetsScreen />);
    await openSheetFor("Groceries", "250");
    expect(await screen.findByText("Budget saved")).toBeOnTheScreen();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ categoryId: "c-groceries", amount: 25000, fromMonth: "2026-11" });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(Haptics.notificationAsync).not.toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  });

  it("saving 0 shows Budget must be greater than 0 and plays the error haptic", async () => {
    const calls = mockFetch({ ...routes(), "PUT /api/budgets": { status: 200, body: {} } });
    await renderWithClient(<BudgetsScreen />);
    await openSheetFor("Groceries", "0");
    expect(screen.getByText("Budget must be greater than 0")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });
});
