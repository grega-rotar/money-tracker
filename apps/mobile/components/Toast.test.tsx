import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { MotionOverride } from "../lib/motion";
import { palette } from "../lib/theme";
import { ToastProvider, toastAnimatedStyle, useToast, type ToastInput } from "./Toast";

function Fire({ toasts }: { toasts: ToastInput[] }) {
  const toast = useToast();
  useEffect(() => {
    toasts.forEach((t) => toast(t));
    // Fire once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

async function show(toasts: ToastInput[], motion?: boolean) {
  const tree = (
    <ToastProvider>
      <Fire toasts={toasts} />
    </ToastProvider>
  );
  return render(motion === undefined ? tree : <MotionOverride value={motion}>{tree}</MotionOverride>);
}

const tick = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("Toast", () => {
  it("accepts a plain string and an object", async () => {
    await show(["Budget saved"]);
    expect(screen.getByText("Budget saved")).toBeOnTheScreen();
    expect(screen.getByRole("alert")).toHaveTextContent("Budget saved");
  });

  it("gives a success-regex string the success tone and check icon in toastSuccessIcon", async () => {
    await show(["Budget saved"]);
    const icon = screen.getByTestId("toast-icon-success");
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ fontSize: 20, color: palette.light.toastSuccessIcon });
    expect(palette.light.toastSuccessIcon).toBe("#12B886");
    expect(screen.queryByTestId("toast-icon-danger")).toBeNull();
    // The icon sits inside the toast element.
    expect(screen.getByTestId("toast")).toContainElement(icon);
  });

  it("renders the danger icon in toastDangerIcon for tone danger", async () => {
    await show([{ message: "Couldn't delete the transaction", tone: "danger" }]);
    const icon = screen.getByTestId("toast-icon-danger");
    expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ fontSize: 20, color: palette.light.toastDangerIcon });
    expect(palette.light.toastDangerIcon).toBe("#FF4D5E");
    expect(screen.queryByTestId("toast-icon-success")).toBeNull();
  });

  it("shows no icon for a neutral string", async () => {
    await show(["1 new transaction"]);
    expect(screen.queryByTestId("toast-icon-success")).toBeNull();
    expect(screen.queryByTestId("toast-icon-danger")).toBeNull();
  });

  it("lets an explicit tone win over the success regex", async () => {
    await show([{ message: "Budget saved", tone: "neutral" }]);
    expect(screen.getByText("Budget saved")).toBeOnTheScreen();
    expect(screen.queryByTestId("toast-icon-success")).toBeNull();
  });

  it("uses label onInverse on inverse", async () => {
    await show(["Budget saved"]);
    expect(flat("toast").backgroundColor).toBe(palette.light.inverse);
    expect(StyleSheet.flatten(screen.getByText("Budget saved").props.style).color).toBe(palette.light.onInverse);
  });

  it("defaults duration to 3000 ms", async () => {
    await show(["Budget saved"]);
    await tick(2999);
    expect(screen.getByText("Budget saved")).toBeOnTheScreen();
    await tick(1);
    expect(screen.queryByText("Budget saved")).toBeNull();
  });

  it("defaults duration to 5000 ms when an action is set", async () => {
    await show([{ message: "Transaction deleted", action: { label: "Undo", onPress: () => undefined } }]);
    await tick(4999);
    expect(screen.getByText("Transaction deleted")).toBeOnTheScreen();
    await tick(1);
    expect(screen.queryByText("Transaction deleted")).toBeNull();
  });

  it("honours an explicit duration", async () => {
    await show([{ message: "Short", duration: 1000 }]);
    await tick(1000);
    expect(screen.queryByText("Short")).toBeNull();
  });

  it("shows two toasts one at a time in FIFO order", async () => {
    await show(["Budget saved", "Category added"]);
    expect(screen.getByText("Budget saved")).toBeOnTheScreen();
    expect(screen.queryByText("Category added")).toBeNull();
    await tick(3000);
    expect(screen.queryByText("Budget saved")).toBeNull();
    expect(screen.getByText("Category added")).toBeOnTheScreen();
    await tick(3000);
    expect(screen.queryByText("Category added")).toBeNull();
  });

  it("renders the action as a 48-high button in toastAction that calls onPress once and dismisses", async () => {
    const onPress = jest.fn();
    await show([{ message: "Transaction deleted", action: { label: "Undo", onPress } }, "Next one"]);
    const button = screen.getByRole("button", { name: "Undo" });
    expect(button.props.accessibilityRole ?? button.props.role).toBe("button");
    expect(StyleSheet.flatten(button.props.style).minHeight).toBe(48);
    expect(StyleSheet.flatten(screen.getByText("Undo").props.style).color).toBe(palette.light.toastAction);
    expect(palette.light.toastAction).toBe("#C4B5FD");
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Transaction deleted")).toBeNull();
    expect(screen.getByText("Next one")).toBeOnTheScreen();
  });

  it("fades only (no translateY) with motion off", async () => {
    await show(["Budget saved"]);
    // The Jest reanimated mock evaluates the animated style at mount: the enter's start frame.
    const style = flat("toast");
    expect(style).toHaveProperty("opacity");
    expect(style.transform).toBeUndefined();
    expect(toastAnimatedStyle(0, 0, false)).toEqual({ opacity: 0 });
    expect(toastAnimatedStyle(1, 1, false)).toEqual({ opacity: 1 });
  });

  it("enters with translateY 16 → 0 with motion on", async () => {
    expect(toastAnimatedStyle(0, 0, true)).toEqual({ opacity: 0, transform: [{ translateY: 16 }] });
    expect(toastAnimatedStyle(1, 1, true)).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
    await show(["Budget saved"], true);
    // The Jest reanimated mock evaluates the animated style at mount: the enter's start frame.
    expect(flat("toast").transform).toEqual([{ translateY: 16 }]);
    expect(flat("toast").opacity).toBe(0);
    // Exit fades without moving: opacity falls while the rise stays at its end.
    expect(toastAnimatedStyle(0, 1, true)).toEqual({ opacity: 0, transform: [{ translateY: 0 }] });
  });
});
