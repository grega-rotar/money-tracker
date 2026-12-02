import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { AppState, type AppStateStatus } from "react-native";
import { MotionOverride } from "../../lib/motion";
import { ANA_CATEGORIES, anaNovember, categoryId } from "../../test/ana-november";
import { mockFetch, type FetchCall } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import TransactionsScreen from "./transactions";

// Swipe panes render open and pressable (Jest cannot drive the pan; see test/swipeable-mock.tsx).
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const { MockSwipeable } = jest.requireActual("../../test/swipeable-mock");
  return { __esModule: true, default: MockSwipeable };
});

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const hidden = { includeHiddenElements: true } as const;
const size = (id: string) => screen.getByTestId(id, hidden).props.style;
const base = {
  "GET /api/categories": { status: 200, body: { items: [] } },
  "GET /api/accounts": { status: 200, body: { items: [] } },
  "GET /api/bank/connections": { status: 200, body: { items: [] } },
};
const EMPTY = { status: 200, body: { items: [], nextCursor: null } };

describe("Transactions tab states", () => {
  it("an empty month shows Clink sleepy 160", async () => {
    mockParams = { month: "2026-10" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("No transactions in October 2026")).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 160, height: 160 }]));
  });

  it("a search with no results shows Clink sleepy 120 and Clear search", async () => {
    mockParams = { month: "2026-11", q: "zzzz" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText('No transactions match "zzzz"')).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
    // The search field has its own clear icon with the same label; this is the EmptyState action.
    expect(screen.getByText("Clear search")).toBeOnTheScreen();
  });

  it("a filter with no results shows Clink sleepy 120", async () => {
    mockParams = { month: "2026-11", category: "c-groceries" };
    mockFetch({ ...base, "GET /api/transactions": EMPTY });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("No transactions match these filters")).toBeOnTheScreen();
    expect(size("clink-sleepy")).toEqual(expect.arrayContaining([{ width: 120, height: 120 }]));
  });

  it("a load error shows Clink oops 96 and Couldn't load transactions.", async () => {
    mockParams = { month: "2026-11" };
    mockFetch({ ...base, "GET /api/transactions": { status: 500, body: { error: "boom" } } });
    await renderWithClient(<TransactionsScreen />);
    expect(await screen.findByText("Couldn't load transactions.")).toBeOnTheScreen();
    expect(size("clink-oops")).toEqual(expect.arrayContaining([{ width: 96, height: 96 }]));
    expect(screen.getByRole("button", { name: "Retry" })).toBeOnTheScreen();
  });
});

/* ------------------------------------------------------------------ */
/* UI-009a: day totals, actions sheet and undoable delete               */
/* ------------------------------------------------------------------ */

const NOVEMBER = anaNovember();
const idOf = (description: string) => NOVEMBER.find((t) => t.description === description)!.id;

/** Ana's November, with a PATCH that really changes the list the next GET returns. */
function mockNovember(overrides: Record<string, { status: number; body: unknown }> = {}) {
  let rows = anaNovember();
  const patch = (id: string) => (body: unknown) => {
    const { categoryId: cid } = body as { categoryId: string };
    rows = rows.map((t) =>
      t.id === id ? { ...t, categoryId: cid, categoryName: ANA_CATEGORIES.find((c) => c.id === cid)!.name, categorySource: "user" } : t,
    );
    return { status: 200, body: rows.find((t) => t.id === id) };
  };
  return mockFetch({
    ...base,
    "GET /api/categories": { status: 200, body: { items: ANA_CATEGORIES } },
    "GET /api/transactions": () => ({ status: 200, body: { items: rows, nextCursor: null } }),
    ...Object.fromEntries(NOVEMBER.map((t) => [`PATCH /api/transactions/${t.id}`, patch(t.id)])),
    ...Object.fromEntries(
      NOVEMBER.map((t) => [
        `DELETE /api/transactions/${t.id}`,
        () => {
          rows = rows.filter((r) => r.id !== t.id);
          return { status: 200, body: {} };
        },
      ]),
    ),
    ...overrides,
  });
}

const deletes = (calls: FetchCall[]) => calls.filter((c) => c.method === "DELETE");
const rows = () => screen.queryAllByTestId("transaction-row");
const rowOf = (description: string) =>
  rows().find((r) => within(r).queryByTestId("transaction-description")?.props.children === description)!;
const groupOf = (header: string) => screen.getAllByTestId("transaction-group").find((g) => within(g).queryByText(header))!;

async function openActions(description: string) {
  await fireEvent(rowOf(description), "longPress");
  return screen.getByTestId("row-actions");
}

async function deleteRow(description: string) {
  const sheet = await openActions(description);
  // Scoped to the sheet: every row's swipe pane is also a "Delete" button (UI-009b).
  await fireEvent.press(within(sheet).getByRole("button", { name: "Delete" }));
}

async function renderNovember() {
  mockParams = { month: "2026-11" };
  await renderWithClient(<TransactionsScreen />);
  await screen.findAllByTestId("transaction-row");
}

describe("Transactions day totals (UI-009a)", () => {
  beforeEach(() => mockNovember());

  it("shows the signed base-currency total of non-transfer rows per day", async () => {
    await renderNovember();
    const total = (header: string) => within(groupOf(header)).queryByTestId("group-total");
    expect(within(groupOf("2 Nov")).getByTestId("group-header")).toHaveTextContent("2 Nov");
    expect(total("2 Nov")).toHaveTextContent("−€42.50");
    expect(total("1 Nov")).toHaveTextContent("+€2,500.00");
    // Amazon US$129.99 at 1 EUR = 1.15 USD.
    expect(total("15 Nov")).toHaveTextContent("−€113.03");
    expect(total("8 Nov")).toBeNull();
    const style = (total("2 Nov")!.props.style as object[]).flat(Infinity);
    expect(style).toEqual(expect.arrayContaining([expect.objectContaining({ fontVariant: ["tabular-nums"] })]));
  });
});

describe("Transactions row actions (UI-009a)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("a long-press gives a light haptic and opens the actions sheet titled with the description", async () => {
    mockNovember();
    await renderNovember();
    const sheet = await openActions("Starbucks");
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(within(sheet).getByRole("header")).toHaveTextContent("Starbucks");
    expect(within(sheet).getByRole("header").props.numberOfLines).toBe(1);
    for (const name of ["Edit", "Change category", "Delete"]) expect(within(sheet).getByRole("button", { name })).toBeOnTheScreen();
  });

  it("a bank row's sheet has no Delete", async () => {
    const bankRows = anaNovember().map((t) => (t.description === "Starbucks" ? { ...t, source: "bank" as const } : t));
    mockNovember({ "GET /api/transactions": { status: 200, body: { items: bankRows, nextCursor: null } } });
    await renderNovember();
    const sheet = await openActions("Starbucks");
    expect(within(sheet).queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("a right-click (web context menu) opens the same sheet and stops the browser menu", async () => {
    mockNovember();
    await renderNovember();
    const preventDefault = jest.fn();
    await fireEvent(rowOf("Starbucks"), "contextMenu", { preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(within(screen.getByTestId("row-actions")).getByRole("header")).toHaveTextContent("Starbucks");
  });

  it("Edit opens the transaction", async () => {
    const { router } = jest.requireMock("expo-router") as { router: { push: jest.Mock } };
    mockNovember();
    await renderNovember();
    await openActions("Starbucks");
    await fireEvent.press(screen.getByRole("button", { name: "Edit" }));
    expect(router.push).toHaveBeenCalledWith(`/transaction/${idOf("Starbucks")}`);
  });

  it("Change category opens Pick a category and PATCHes the chosen category", async () => {
    const calls = mockNovember();
    await renderNovember();
    expect(within(rowOf("Market stall")).getByTestId("transaction-label")).toHaveTextContent("Uncategorised");
    await openActions("Market stall");
    await fireEvent.press(screen.getByRole("button", { name: "Change category" }));
    expect(screen.getByText("Pick a category")).toBeOnTheScreen();
    await fireEvent.press(within(screen.getByTestId("category-sheet")).getByRole("radio", { name: "Groceries" }));
    expect(await screen.findByText("Transaction saved")).toBeOnTheScreen();
    const patch = calls.filter((c) => c.method === "PATCH");
    expect(patch).toEqual([
      { method: "PATCH", path: `/api/transactions/${idOf("Market stall")}`, body: { categoryId: categoryId("Groceries") } },
    ]);
    expect(within(rowOf("Market stall")).getByTestId("transaction-label")).toHaveTextContent("Groceries");
    expect(screen.queryByText("Pick a category")).toBeNull();
  });
});

describe("Transactions undoable delete (UI-009a)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("Delete hides the row at once, shows Undo, warns and sends no DELETE yet", async () => {
    const calls = mockNovember();
    await renderNovember();
    expect(rows()).toHaveLength(20);
    await deleteRow("Starbucks");
    expect(rows()).toHaveLength(19);
    expect(screen.queryByTestId("row-actions")).toBeNull();
    expect(within(screen.getByTestId("toast")).getByText("Transaction deleted")).toBeOnTheScreen();
    expect(within(screen.getByTestId("toast")).getByRole("button", { name: "Undo" })).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    expect(deletes(calls)).toEqual([]);
    // The toast stays for 5000 ms (it has an action).
    await act(async () => jest.advanceTimersByTime(4900));
    expect(screen.getByText("Transaction deleted")).toBeOnTheScreen();
  });

  it("Undo within 5000 ms restores the row and never sends a DELETE", async () => {
    const calls = mockNovember();
    await renderNovember();
    await deleteRow("Starbucks");
    await act(async () => jest.advanceTimersByTime(3000));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(rows()).toHaveLength(20);
    await act(async () => jest.advanceTimersByTime(6000));
    expect(deletes(calls)).toEqual([]);
    expect(rows()).toHaveLength(20);
  });

  it("without Undo, exactly one DELETE goes out at 5000 ms and the dependent queries are invalidated", async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, "invalidateQueries");
    const calls = mockNovember();
    await renderNovember();
    await deleteRow("Starbucks");
    await act(async () => jest.advanceTimersByTime(4999));
    expect(deletes(calls)).toEqual([]);
    await act(async () => jest.advanceTimersByTime(1));
    expect(deletes(calls)).toEqual([{ method: "DELETE", path: `/api/transactions/${idOf("Starbucks")}`, body: undefined }]);
    await act(async () => jest.advanceTimersByTime(2000));
    const keys = invalidate.mock.calls.map(([f]) => JSON.stringify(f?.queryKey));
    for (const key of [["transactions"], ["summary"], ["streak"]]) expect(keys).toContain(JSON.stringify(key));
    expect(deletes(calls)).toHaveLength(1);
    // The refetched list no longer has it.
    expect(rows()).toHaveLength(19);
    expect(screen.queryByText("Starbucks")).toBeNull();
  });

  it("a failed DELETE brings the row back with a danger toast", async () => {
    const calls = mockNovember({ [`DELETE /api/transactions/${idOf("Starbucks")}`]: { status: 500, body: { error: "boom" } } });
    await renderNovember();
    await deleteRow("Starbucks");
    expect(rows()).toHaveLength(19);
    await act(async () => jest.advanceTimersByTime(5000));
    expect(deletes(calls)).toHaveLength(1);
    expect(await screen.findByText("Couldn't delete the transaction")).toBeOnTheScreen();
    expect(screen.getByTestId("toast-icon-danger")).toBeOnTheScreen();
    expect(rows()).toHaveLength(20);
  });

  it("a pending delete is sent at once when the screen unmounts", async () => {
    const calls = mockNovember();
    mockParams = { month: "2026-11" };
    const view = await renderWithClient(<TransactionsScreen />);
    await screen.findAllByTestId("transaction-row");
    await deleteRow("Starbucks");
    expect(deletes(calls)).toEqual([]);
    await view.unmount();
    expect(deletes(calls)).toHaveLength(1);
    await act(async () => jest.advanceTimersByTime(6000));
    expect(deletes(calls)).toHaveLength(1);
  });

  it("a pending delete is sent at once when the app goes to the background", async () => {
    const listeners: ((s: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.push(listener as (s: AppStateStatus) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const calls = mockNovember();
    await renderNovember();
    await deleteRow("Starbucks");
    expect(listeners.length).toBeGreaterThan(0);
    await act(async () => listeners.forEach((l) => l("background")));
    expect(deletes(calls)).toEqual([{ method: "DELETE", path: `/api/transactions/${idOf("Starbucks")}`, body: undefined }]);
    await act(async () => jest.advanceTimersByTime(6000));
    expect(deletes(calls)).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------ */
/* UI-009b: swipe panes, screen-reader actions and new-row flash        */
/* ------------------------------------------------------------------ */

const paneOf = (description: string, pane: "swipe-delete" | "swipe-category") =>
  within(screen.getAllByTestId("swipeable-row").find((s) => within(s).queryByText(description))!).queryByTestId(pane);

describe("Transactions swipe and screen-reader actions (UI-009b)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("swipe-delete runs the deferred delete: row hidden, Undo toast, warning, DELETE only at 5000 ms", async () => {
    const calls = mockNovember();
    await renderNovember();
    expect(rows()).toHaveLength(20);
    await fireEvent.press(paneOf("Market stall", "swipe-delete")!);
    expect(rows()).toHaveLength(19);
    expect(within(screen.getByTestId("toast")).getByText("Transaction deleted")).toBeOnTheScreen();
    expect(within(screen.getByTestId("toast")).getByRole("button", { name: "Undo" })).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
    expect(deletes(calls)).toEqual([]);
    await act(async () => jest.advanceTimersByTime(5000));
    expect(deletes(calls)).toEqual([{ method: "DELETE", path: `/api/transactions/${idOf("Market stall")}`, body: undefined }]);
  });

  it("swipe-delete then Undo restores the row and never sends a DELETE", async () => {
    const calls = mockNovember();
    await renderNovember();
    await fireEvent.press(paneOf("Market stall", "swipe-delete")!);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(rows()).toHaveLength(20);
    await act(async () => jest.advanceTimersByTime(6000));
    expect(deletes(calls)).toEqual([]);
  });

  it("swipe-category opens Pick a category", async () => {
    mockNovember();
    await renderNovember();
    await fireEvent.press(paneOf("Market stall", "swipe-category")!);
    expect(within(screen.getByTestId("category-sheet")).getByText("Pick a category")).toBeOnTheScreen();
  });

  it("bank rows have no swipe-delete pane", async () => {
    const bankRows = anaNovember().map((t) => (t.description === "Starbucks" ? { ...t, source: "bank" as const } : t));
    mockNovember({ "GET /api/transactions": { status: 200, body: { items: bankRows, nextCursor: null } } });
    await renderNovember();
    expect(paneOf("Starbucks", "swipe-delete")).toBeNull();
    expect(paneOf("Starbucks", "swipe-category")).not.toBeNull();
    expect(paneOf("Market stall", "swipe-delete")).not.toBeNull();
  });

  it("every row has Edit, Change category and Delete screen-reader actions (no Delete on bank rows)", async () => {
    const bankRows = anaNovember().map((t) => (t.description === "Starbucks" ? { ...t, source: "bank" as const } : t));
    mockNovember({ "GET /api/transactions": { status: 200, body: { items: bankRows, nextCursor: null } } });
    await renderNovember();
    const all = [
      { name: "edit", label: "Edit" },
      { name: "changeCategory", label: "Change category" },
      { name: "delete", label: "Delete" },
    ];
    for (const r of rows()) {
      const bank = within(r).getByTestId("transaction-description").props.children === "Starbucks";
      expect(r.props.accessibilityActions).toEqual(bank ? all.slice(0, 2) : all);
    }
  });

  it("the screen-reader delete action runs the deferred delete", async () => {
    const calls = mockNovember();
    await renderNovember();
    await fireEvent(rowOf("Starbucks"), "accessibilityAction", { nativeEvent: { actionName: "delete" } });
    expect(rows()).toHaveLength(19);
    expect(screen.getByText("Transaction deleted")).toBeOnTheScreen();
    expect(deletes(calls)).toEqual([]);
    await act(async () => jest.advanceTimersByTime(5000));
    expect(deletes(calls)).toHaveLength(1);
  });

  it("the screen-reader changeCategory and edit actions open the picker and the transaction", async () => {
    const { router } = jest.requireMock("expo-router") as { router: { push: jest.Mock } };
    mockNovember();
    await renderNovember();
    await fireEvent(rowOf("Market stall"), "accessibilityAction", { nativeEvent: { actionName: "changeCategory" } });
    expect(screen.getByTestId("category-sheet")).toBeOnTheScreen();
    expect(screen.getByText("Pick a category")).toBeOnTheScreen();
    await fireEvent(rowOf("Starbucks"), "accessibilityAction", { nativeEvent: { actionName: "edit" } });
    expect(router.push).toHaveBeenCalledWith(`/transaction/${idOf("Starbucks")}`);
  });
});

describe("Transactions new-row flash (UI-009b)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const COFFEE = { ...anaNovember()[0]!, id: "tx-new-coffee", description: "Coffee", amount: -450, date: "2026-11-30" };

  async function renderWithNewRow(motion: boolean) {
    let list = anaNovember();
    mockNovember();
    mockFetch({
      ...base,
      "GET /api/categories": { status: 200, body: { items: ANA_CATEGORIES } },
      "GET /api/transactions": () => ({ status: 200, body: { items: list, nextCursor: null } }),
    });
    mockParams = { month: "2026-11" };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { QueryClientProvider } = jest.requireActual("@tanstack/react-query");
    const { ToastProvider } = jest.requireActual("../../components/Toast");
    const { GestureHandlerRootView } = jest.requireActual("react-native-gesture-handler");
    const { render } = jest.requireActual("@testing-library/react-native");
    await render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <MotionOverride value={motion}>
          <QueryClientProvider client={client}>
            <ToastProvider>
              <TransactionsScreen />
            </ToastProvider>
          </QueryClientProvider>
        </MotionOverride>
      </GestureHandlerRootView>,
    );
    await screen.findAllByTestId("transaction-row");
    // The first load marks nothing as new.
    expect(screen.queryByTestId("row-flash")).toBeNull();
    list = [COFFEE, ...list];
    await act(async () => client.invalidateQueries({ queryKey: ["transactions"] }));
    // React Query hands results to React on a 0 ms timer.
    await act(async () => jest.advanceTimersByTime(0));
    // No findBy here: it advances the fake timers and would eat the 600 ms flash.
    expect(screen.getByText("Coffee")).toBeOnTheScreen();
  }

  it("with motion, a row added since the last render flashes for 600 ms, only that row", async () => {
    await renderWithNewRow(true);
    const flashes = screen.getAllByTestId("row-flash");
    expect(flashes).toHaveLength(1);
    expect(within(rowOf("Coffee")).getByTestId("row-flash")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(599));
    expect(screen.getByTestId("row-flash")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId("row-flash")).toBeNull();
  });

  it("with motion off there is no row-flash", async () => {
    await renderWithNewRow(false);
    expect(screen.queryByTestId("row-flash")).toBeNull();
  });
});
