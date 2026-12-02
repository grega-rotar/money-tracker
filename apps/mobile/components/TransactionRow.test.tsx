import { act, fireEvent, render as rtlRender, screen, within } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride, springs } from "../lib/motion";
import type { Transaction } from "../lib/types";
import { swipeableMethods, swipeableProps } from "../test/swipeable-mock";
import { TransactionRow } from "./TransactionRow";

// The real swipeable by default; `mockOpenPanes` swaps in the stand-in that renders both
// panes pressable (see test/swipeable-mock.tsx).
let mockOpenPanes = false;
jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const real = jest.requireActual("react-native-gesture-handler/ReanimatedSwipeable");
  const { MockSwipeable } = jest.requireActual("../test/swipeable-mock");
  const Swipeable = (props: object) => (mockOpenPanes ? MockSwipeable(props) : real.default(props));
  return { __esModule: true, ...real, default: Swipeable };
});

/** Rows sit under the app's GestureHandlerRootView (app/_layout). */
const render = (ui: ReactElement) => rtlRender(<GestureHandlerRootView style={{ flex: 1 }}>{ui}</GestureHandlerRootView>);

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

/* ------------------------------------------------------------------ */
/* UI-009b: swipe panes, screen-reader actions and new-row flash        */
/* ------------------------------------------------------------------ */

const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

function actionRow(tx: Transaction = base, extra: Partial<Parameters<typeof TransactionRow>[0]> = {}) {
  const handlers = { onPress: jest.fn(), onChangeCategory: jest.fn(), onDelete: jest.fn() };
  return { handlers, el: <TransactionRow tx={tx} {...handlers} {...extra} /> };
}

describe("TransactionRow swipe panes (UI-009b)", () => {
  // The real swipeable renders closed panes at pointerEvents none; these tests check
  // the panes themselves, so they render through the open-panes stand-in.
  beforeEach(() => {
    mockOpenPanes = true;
    swipeableProps.length = 0;
    jest.clearAllMocks();
  });
  afterEach(() => {
    mockOpenPanes = false;
  });

  it("the real ReanimatedSwipeable renders the row and both panes", async () => {
    mockOpenPanes = false;
    const { el } = actionRow();
    await render(el);
    expect(within(screen.getByTestId("swipeable-row")).getByTestId("transaction-row")).toBeOnTheScreen();
    expect(screen.getByTestId("swipe-delete", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("swipe-category", { includeHiddenElements: true })).toBeTruthy();
  });

  it("wraps the row in a swipeable with activeOffsetX ±12", async () => {
    const { el } = actionRow();
    await render(el);
    const swipeable = screen.getByTestId("swipeable-row");
    expect(within(swipeable).getByTestId("transaction-row")).toBeOnTheScreen();
    // Gesture handler turns these into the pan's activeOffsetX [-12, 12].
    const props = swipeableProps.at(-1)!;
    expect(props.dragOffsetFromLeft).toBe(12);
    expect(props.dragOffsetFromRight).toBe(-12);
  });

  it("the right pane is swipe-delete: danger #C62828, width 80, trash 22 and a white Delete label", async () => {
    const { el } = actionRow();
    await render(el);
    const pane = flat("swipe-delete");
    expect(pane.backgroundColor).toBe("#C62828");
    expect(pane.width).toBe(80);
    const icon = within(screen.getByTestId("swipe-delete")).getByTestId("swipe-delete-icon");
    expect(icon.props.name ?? icon.props.children).toBeDefined();
    expect(StyleSheet.flatten(icon.props.style).fontSize).toBe(22);
    const label = within(screen.getByTestId("swipe-delete")).getByText("Delete");
    expect(StyleSheet.flatten(label.props.style).color).toBe("#FFFFFF");
  });

  it("the left pane is swipe-category: primary #5B3DF5, pricetag and a Category label in onPrimary", async () => {
    const { el } = actionRow();
    await render(el);
    const pane = flat("swipe-category");
    expect(pane.backgroundColor).toBe("#5B3DF5");
    expect(pane.width).toBe(80);
    expect(within(screen.getByTestId("swipe-category")).getByTestId("swipe-category-icon")).toBeOnTheScreen();
    const label = within(screen.getByTestId("swipe-category")).getByText("Category");
    expect(StyleSheet.flatten(label.props.style).color).toBe("#FFFFFF");
  });

  it("a bank row has no swipe-delete pane", async () => {
    const { el } = actionRow({ ...base, source: "bank" });
    await render(el);
    expect(screen.queryByTestId("swipe-delete")).toBeNull();
    expect(screen.getByTestId("swipe-category")).toBeOnTheScreen();
  });

  it("pressing the panes calls onDelete and onChangeCategory", async () => {
    const { el, handlers } = actionRow();
    await render(el);
    await fireEvent.press(screen.getByTestId("swipe-delete"));
    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
    // The deleted row unmounts, so its swipeable is not closed (see TransactionRow).
    expect(swipeableMethods.close).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("swipe-category"));
    expect(handlers.onChangeCategory).toHaveBeenCalledTimes(1);
    expect(swipeableMethods.close).toHaveBeenCalledTimes(1);
  });

  it("a pane's face darkens to its lip colour while pressed", async () => {
    const { el } = actionRow();
    await render(el);
    await fireEvent(screen.getByTestId("swipe-delete"), "pressIn");
    expect(flat("swipe-delete").backgroundColor).toBe("#8E1B1B");
    await fireEvent(screen.getByTestId("swipe-delete"), "pressOut");
    expect(flat("swipe-delete").backgroundColor).toBe("#C62828");
    await fireEvent(screen.getByTestId("swipe-category"), "pressIn");
    expect(flat("swipe-category").backgroundColor).toBe("#3F25C7");
  });

  it("the click that ends a drag does not open the row; a tap on an open row closes it", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const { el, handlers } = actionRow();
    await render(el);
    const props = () => swipeableProps.at(-1)! as unknown as Record<string, () => void>;
    // Web: drag starts, mouse-up fires a click on the row → ignored.
    await act(async () => props().onSwipeableOpenStartDrag!());
    await fireEvent.press(screen.getByTestId("transaction-row"));
    expect(handlers.onPress).not.toHaveBeenCalled();
    // The pane settled open just before the click → still the swipe's click.
    await act(async () => props().onSwipeableOpen!());
    await fireEvent.press(screen.getByTestId("transaction-row"));
    expect(handlers.onPress).not.toHaveBeenCalled();
    // Later, a tap on the open row closes it instead of opening the transaction.
    now.mockReturnValue(11_000);
    await fireEvent.press(screen.getByTestId("transaction-row"));
    expect(handlers.onPress).not.toHaveBeenCalled();
    expect(swipeableMethods.close).toHaveBeenCalledTimes(1);
    await act(async () => props().onSwipeableClose!());
    now.mockReturnValue(12_000);
    await fireEvent.press(screen.getByTestId("transaction-row"));
    expect(handlers.onPress).toHaveBeenCalledTimes(1);
    now.mockRestore();
  });

  it("a row without action handlers has no swipeable and no panes", async () => {
    await render(<TransactionRow tx={base} />);
    expect(screen.queryByTestId("swipeable-row")).toBeNull();
    expect(screen.queryByTestId("swipe-delete")).toBeNull();
  });
});

describe("TransactionRow screen-reader actions (UI-009b)", () => {
  it("lists Edit, Change category and Delete", async () => {
    const { el } = actionRow();
    await render(el);
    expect(screen.getByTestId("transaction-row").props.accessibilityActions).toEqual([
      { name: "edit", label: "Edit" },
      { name: "changeCategory", label: "Change category" },
      { name: "delete", label: "Delete" },
    ]);
  });

  it("a bank row has no delete action", async () => {
    const { el } = actionRow({ ...base, source: "bank" });
    await render(el);
    expect(screen.getByTestId("transaction-row").props.accessibilityActions).toEqual([
      { name: "edit", label: "Edit" },
      { name: "changeCategory", label: "Change category" },
    ]);
  });

  it("each action calls its handler", async () => {
    const { el, handlers } = actionRow();
    await render(el);
    const row = screen.getByTestId("transaction-row");
    await fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "edit" } });
    expect(handlers.onPress).toHaveBeenCalledTimes(1);
    await fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "changeCategory" } });
    expect(handlers.onChangeCategory).toHaveBeenCalledTimes(1);
    await fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "delete" } });
    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
  });
});

describe("TransactionRow new-row flash (UI-009b)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("with motion, a new row pops from 0.9 with springs.pop and flashes primarySoft for 600 ms", async () => {
    const spring = jest.spyOn(Reanimated, "withSpring");
    const { el } = actionRow(base, { isNew: true });
    await render(<MotionOverride value={true}>{el}</MotionOverride>);
    expect(spring).toHaveBeenCalledWith(1, springs.pop);
    const { NEW_ROW_FROM } = jest.requireActual("./TransactionRow") as { NEW_ROW_FROM: number };
    expect(NEW_ROW_FROM).toBe(0.9);
    expect(flat("row-flash").backgroundColor).toBe("#E9E4FF");
    await act(async () => jest.advanceTimersByTime(599));
    expect(screen.getByTestId("row-flash")).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(1));
    expect(screen.queryByTestId("row-flash")).toBeNull();
  });

  it("with motion off a new row has no flash and no pop", async () => {
    const spring = jest.spyOn(Reanimated, "withSpring");
    const { el } = actionRow(base, { isNew: true });
    await render(el);
    expect(screen.queryByTestId("row-flash")).toBeNull();
    expect(spring).not.toHaveBeenCalledWith(1, springs.pop);
  });

  it("with motion, a row that is not new has no flash", async () => {
    const { el } = actionRow();
    await render(<MotionOverride value={true}>{el}</MotionOverride>);
    expect(screen.queryByTestId("row-flash")).toBeNull();
  });
});

describe("TransactionRow web keyboard (UI-016)", () => {
  it("Shift+F10 and the ContextMenu key open the actions; other keys (Tab) do nothing", async () => {
    const onContextMenu = jest.fn();
    await render(<TransactionRow tx={base} onPress={jest.fn()} onContextMenu={onContextMenu} />);
    const row = screen.getByTestId("transaction-row");
    // The web focus ring shared with chunky pressables (3 px primary outline on :focus-visible).
    expect(row.props.dataSet).toEqual({ focusring: "" });
    const key = (k: string, shiftKey = false) => {
      const preventDefault = jest.fn();
      fireEvent(row, "keyDown", { key: k, shiftKey, nativeEvent: { key: k, shiftKey }, preventDefault });
      return preventDefault;
    };
    expect(key("Tab")).not.toHaveBeenCalled();
    expect(key("F10")).not.toHaveBeenCalled();
    expect(onContextMenu).not.toHaveBeenCalled();
    expect(key("F10", true)).toHaveBeenCalled();
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expect(key("ContextMenu")).toHaveBeenCalled();
    expect(onContextMenu).toHaveBeenCalledTimes(2);
  });
});
