import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { TransactionForm, type TransactionFormValues } from "./TransactionForm";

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
});
