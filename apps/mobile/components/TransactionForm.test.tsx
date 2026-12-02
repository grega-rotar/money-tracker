import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride, springs } from "../lib/motion";
import { TransactionForm, type TransactionFormValues } from "./TransactionForm";
import { AMOUNT_MIN_FONT_SCALE, amountFontScale } from "./ui";

const ACCOUNTS = [
  { id: "acc-cash", name: "Cash", currency: "EUR", openingBalance: 10000, balance: 8800, bankConnectionId: null },
  { id: "acc-usd", name: "Revolut USD", currency: "USD", openingBalance: 0, balance: 10001, bankConnectionId: null },
];
const CATEGORIES = [
  { id: "cat-eat", name: "Eating out", icon: "restaurant", color: "#EF6C00" },
  { id: "cat-gro", name: "Groceries", icon: "cart", color: "#2E7D32" },
  { id: "cat-shop", name: "Shopping", icon: "bag", color: "#00838F" },
];

async function submitWithAmount(typed: string) {
  const onSubmit = jest.fn<Promise<void>, [TransactionFormValues]>(async () => undefined);
  await render(
    <TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={onSubmit} />,
  );
  await fireEvent.changeText(screen.getByLabelText("Amount"), typed);
  await fireEvent.changeText(screen.getByLabelText("Description"), "Coffee");
  await fireEvent.press(screen.getByRole("radio", { name: "Cash" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  return onSubmit;
}

describe("TransactionForm", () => {
  it("has the Expense toggle on by default", async () => {
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />);
    expect(screen.getByRole("switch", { name: "Expense" })).toBeChecked();
  });

  it.each(["12,50", "12.50"])("submits %s as -1250 when Expense is on", async (typed) => {
    const onSubmit = await submitWithAmount(typed);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ amount: -1250, accountId: "acc-cash", description: "Coffee", date: "2026-11-22" });
  });

  it("submits a positive amount when Expense is switched off", async () => {
    const onSubmit = jest.fn<Promise<void>, [TransactionFormValues]>(async () => undefined);
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByLabelText("Amount"), "2500");
    await fireEvent.changeText(screen.getByLabelText("Description"), "Salary");
    await fireEvent.press(screen.getByRole("radio", { name: "Cash" }));
    await fireEvent(screen.getByRole("switch", { name: "Expense" }), "valueChange", false);
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ amount: 250000 });
  });

  it("refuses an empty amount without submitting", async () => {
    const onSubmit = await submitWithAmount("");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
  });

  it("plays one error haptic when the amount is empty", async () => {
    jest.mocked(Haptics.notificationAsync).mockClear();
    await submitWithAmount("");
    expect(screen.getByText("Enter an amount")).toBeOnTheScreen();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error);
  });

  it("offers Always categorise \"Amazon\" as Shopping, ticked, once the category changes", async () => {
    const onSubmit = jest.fn<Promise<void>, [TransactionFormValues]>(async () => undefined);
    await render(
      <TransactionForm
        accounts={ACCOUNTS}
        categories={CATEGORIES}
        defaultDate="2026-11-15"
        initial={{ accountId: "acc-usd", amount: -12999, description: "Amazon", date: "2026-11-15", categoryId: null }}
        offerMerchantRule
        onSubmit={onSubmit}
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    await fireEvent.press(screen.getByRole("radio", { name: "Shopping" }));
    const box = screen.getByRole("checkbox", { name: 'Always categorise "Amazon" as Shopping' });
    expect(box).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ categoryId: "cat-shop", applyToMerchant: true });
  });

  it("sends applyToMerchant false when the box is unticked", async () => {
    const onSubmit = jest.fn<Promise<void>, [TransactionFormValues]>(async () => undefined);
    await render(
      <TransactionForm
        accounts={ACCOUNTS}
        categories={CATEGORIES}
        defaultDate="2026-11-15"
        initial={{ accountId: "acc-usd", amount: -12999, description: "Amazon", date: "2026-11-15", categoryId: null }}
        offerMerchantRule
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Shopping" }));
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ applyToMerchant: false });
  });

  it("shows Expense with arrow-up-circle in danger when on, Income with arrow-down-circle in income when off; locked track colours", async () => {
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />);
    const sw = screen.getByRole("switch", { name: "Expense" });
    // The iOS host switch carries trackColor as onTintColor (true) and tintColor (false).
    expect(sw.props.onTintColor).toBe("#C62828");
    expect(sw.props.tintColor).toBe("#15803D");
    expect(screen.getByText("Expense")).toBeOnTheScreen();
    let icon = screen.getByTestId("type-icon", { includeHiddenElements: true });
    expect([icon.props.children].flat()[0]).toBe(String.fromCodePoint(Number(Ionicons.glyphMap["arrow-up-circle"])));
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ color: "#C62828" });

    await fireEvent(sw, "valueChange", false);
    expect(screen.getByText("Income")).toBeOnTheScreen();
    expect(screen.queryByText("Expense")).toBeNull();
    icon = screen.getByTestId("type-icon", { includeHiddenElements: true });
    expect([icon.props.children].flat()[0]).toBe(String.fromCodePoint(Number(Ionicons.glyphMap["arrow-down-circle"])));
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ color: "#15803D" });
    expect(screen.getByRole("switch", { name: "Expense" })).not.toBeChecked();
  });

  it("keeps the locked labels and roles: Amount, Description, Date, Note (after Add a note), radios and Save", async () => {
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />);
    for (const label of ["Amount", "Description", "Date"]) expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Eating out" })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Cash" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Save" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add a note" }));
    expect(screen.getByLabelText("Note")).toBeOnTheScreen();
  });

  it("draws the amount in Nunito Black 44 in an 80-high field and shrinks long numbers down to 0.6", async () => {
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />);
    const input = screen.getByLabelText("Amount");
    const style = StyleSheet.flatten(input.props.style);
    expect(style.fontFamily).toBe("Nunito_900Black");
    expect(style.fontSize).toBe(44);
    const box = screen.getAllByTestId("field-box")[0]!;
    expect(StyleSheet.flatten(box.props.style).minHeight).toBe(80);
    expect(AMOUNT_MIN_FONT_SCALE).toBe(0.6);
    expect(amountFontScale(300, 4)).toBe(1);
    expect(amountFontScale(200, 10)).toBeCloseTo(200 / (10 * 0.62 * 44));
    expect(amountFontScale(50, 20)).toBe(0.6);
  });

  it("pops the amount text on every change with withSequence(withTiming(1.06, 80 ms), withSpring(1, springs.pop)) when motion is on", async () => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    const timing = jest.spyOn(Reanimated, "withTiming");
    const spring = jest.spyOn(Reanimated, "withSpring");
    await render(
      <MotionOverride value={true}>
        <TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />
      </MotionOverride>,
    );
    expect(spring).not.toHaveBeenCalledWith(1, springs.pop);
    await fireEvent.changeText(screen.getByLabelText("Amount"), "4");
    await fireEvent.changeText(screen.getByLabelText("Amount"), "4.5");
    expect(timing.mock.calls.filter(([v, cfg]) => v === 1.06 && (cfg as { duration?: number })?.duration === 80)).toHaveLength(2);
    expect(spring.mock.calls.filter(([v, cfg]) => v === 1 && cfg === springs.pop)).toHaveLength(2);
    expect(seq).toHaveBeenCalledTimes(2);
    seq.mockRestore();
    timing.mockRestore();
    spring.mockRestore();
  });

  it("does not pop the amount with motion off", async () => {
    const spring = jest.spyOn(Reanimated, "withSpring");
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText("Amount"), "4");
    expect(spring.mock.calls.filter(([v, cfg]) => v === 1 && cfg === springs.pop)).toHaveLength(0);
    spring.mockRestore();
  });

  it("plays no success haptic when onSubmit resolves false (the save failed)", async () => {
    jest.mocked(Haptics.notificationAsync).mockClear();
    const onSubmit = jest.fn(async () => false);
    await render(<TransactionForm accounts={ACCOUNTS} categories={CATEGORIES} defaultDate="2026-11-22" onSubmit={onSubmit} />);
    await fireEvent.changeText(screen.getByLabelText("Amount"), "4.50");
    await fireEvent.changeText(screen.getByLabelText("Description"), "Coffee");
    await fireEvent.press(screen.getByRole("radio", { name: "Cash" }));
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
