import { fireEvent, render, screen, within } from "@testing-library/react-native";
import * as RN from "react-native";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import { AiMark } from "./brand/AiMark";
import { EmptyState, InlineRetry } from "./States";

let mockWidth = 400;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: 1 }),
}));

const hidden = { includeHiddenElements: true } as const;
const light = (() => {
  let c: ReturnType<typeof useColors> | undefined;
  function Probe() {
    c = useColors();
    return null;
  }
  return { Probe, get: () => c! };
})();

/** The Svg width inside a Clink root. */
function clinkSize(testID: string): number {
  const root = screen.getByTestId(testID, hidden);
  return RN.StyleSheet.flatten(root.props.style).width as number;
}

afterEach(() => {
  jest.restoreAllMocks();
  mockWidth = 400;
});

describe("EmptyState", () => {
  it("Test 1: Clink sleepy, the message and exactly one primary action button", async () => {
    const onAction = jest.fn();
    await render(<EmptyState message="No budgets yet" action="Set a budget" onAction={onAction} />);
    expect(screen.getByTestId("clink-sleepy", hidden)).toBeTruthy();
    expect(screen.getByText("No budgets yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Set a budget" })).toHaveLength(1);
    fireEvent.press(screen.getByRole("button", { name: "Set a budget" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("Test 2: without onAction there is no button", async () => {
    await render(<EmptyState message="No budgets yet" action="Set a budget" />);
    expect(screen.getByTestId("clink-sleepy", hidden)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByText("Set a budget")).toBeNull();
  });

  it("message in title2, hint in body muted, max width 320", async () => {
    await render(
      <>
        <light.Probe />
        <EmptyState testID="empty" message="No budgets yet" hint="Pick a category." />
      </>,
    );
    const c = light.get();
    const msg = RN.StyleSheet.flatten(screen.getByText("No budgets yet").props.style);
    expect(msg).toMatchObject({ fontFamily: type.title2.fontFamily, fontSize: type.title2.fontSize, color: c.text, textAlign: "center" });
    const hint = RN.StyleSheet.flatten(screen.getByText("Pick a category.").props.style);
    expect(hint).toMatchObject({ fontFamily: type.body.fontFamily, fontSize: type.body.fontSize, color: c.muted });
    expect(RN.StyleSheet.flatten(screen.getByTestId("empty").props.style).maxWidth).toBe(320);
  });

  it("Clink is 160 at width ≥ 360 and 120 below", async () => {
    mockWidth = 360;
    const r = await render(<EmptyState message="Empty" />);
    expect(clinkSize("clink-sleepy")).toBe(160);
    await r.unmount();
    mockWidth = 359;
    await render(<EmptyState message="Empty" />);
    expect(clinkSize("clink-sleepy")).toBe(120);
  });

  it("takes a mood and a size", async () => {
    await render(<EmptyState mood="oops" size={120} message="Empty" />);
    expect(clinkSize("clink-oops")).toBe(120);
    expect(screen.queryAllByTestId("clink-sleepy", hidden)).toHaveLength(0);
  });

  it("art overrides the mascot", async () => {
    await render(<EmptyState art={<AiMark size={56} />} message="Insights aren't available right now." />);
    expect(screen.getByTestId("ai-mark")).toBeTruthy();
    expect(screen.queryAllByTestId(/^clink-/, hidden)).toHaveLength(0);
  });

  it("the mascot is hidden from assistive tech", async () => {
    await render(<EmptyState message="No budgets yet" />);
    expect(screen.queryAllByTestId("clink-sleepy")).toHaveLength(0); // not in the accessible tree
    expect(screen.getByTestId("clink-sleepy", hidden).props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("children render under the action (the unique Add transaction stays unique)", async () => {
    await render(
      <EmptyState message="No transactions yet" action="Add transaction" onAction={jest.fn()}>
        <RN.Text>extra</RN.Text>
      </EmptyState>,
    );
    expect(screen.getAllByRole("button", { name: "Add transaction" })).toHaveLength(1);
    expect(screen.getByText("extra")).toBeTruthy();
  });
});

describe("InlineRetry", () => {
  it("renders Clink oops at 96, the unchanged copy and a Retry button", async () => {
    const onRetry = jest.fn();
    await render(<InlineRetry what="budgets" onRetry={onRetry} />);
    expect(clinkSize("clink-oops")).toBe(96);
    expect(screen.getByText("Couldn't load budgets.")).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Retry" });
    fireEvent.press(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(within(screen.getByTestId("inline-retry")).getAllByRole("button")).toHaveLength(1);
  });
});
