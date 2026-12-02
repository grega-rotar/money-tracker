import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { palette } from "../../lib/theme";
import { mockFetch } from "../../test/mock-fetch";
import { renderWithClient } from "../../test/render";
import { StreakChip } from "./StreakChip";

const L = palette.light;
const hidden = { includeHiddenElements: true } as const;
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};
const streak = (body: object) => ({ "GET /api/streak": { status: 200, body: { today: "2026-11-20", days: STREAK_DAYS, ...body } } });

afterEach(() => jest.restoreAllMocks());

describe("StreakChip", () => {
  it("logged today: Gold face, solid coin, the number and `4-day streak`", async () => {
    mockFetch(streak({ current: 4, todayLogged: true }));
    await renderWithClient(<StreakChip />);
    const chip = await screen.findByTestId("streak-chip");
    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(chip.props.accessibilityRole).toBe("button");
    expect(screen.getByRole("button", { name: "4-day streak" })).toBe(chip);
    expect(flat("streak-chip-face").backgroundColor).toBe("#FFC21A");
    expect(flat("streak-chip").backgroundColor).toBe(L.goldLip);
    expect(screen.getByTestId("streak-coin", hidden).props.dataSet).toEqual({ variant: "solid" });
    expect(StyleSheet.flatten(screen.getByText("4").props.style)).toMatchObject({ color: L.onGold, fontSize: 18 });
    expect(StyleSheet.flatten(screen.getByText("4").props.style).fontFamily).toMatch(/^Nunito_900Black/);
  });

  it("not logged yet today: goldSoft face, outline coin, the keep-it label", async () => {
    mockFetch(streak({ current: 4, todayLogged: false }));
    await renderWithClient(<StreakChip />);
    const chip = await screen.findByTestId("streak-chip");
    expect(flat("streak-chip-face").backgroundColor).toBe("#FFF3CC");
    expect(flat("streak-chip").backgroundColor).toBe(L.goldSoftLip);
    expect(screen.getByTestId("streak-coin", hidden).props.dataSet).toEqual({ variant: "outline" });
    expect(chip.props.accessibilityLabel).toBe("4-day streak, log something today to keep it");
    expect(StyleSheet.flatten(screen.getByText("4").props.style).color).toBe(L.goldText);
  });

  it("no streak: `0` and `Start a streak`", async () => {
    mockFetch(streak({ current: 0, todayLogged: false }));
    await renderWithClient(<StreakChip />);
    await screen.findByTestId("streak-chip");
    expect(screen.getByText("0")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Start a streak" })).toBeOnTheScreen();
  });

  it("is 36 tall on a 3 lip with hitSlop {top:5, bottom:4} (48 in total)", async () => {
    mockFetch(streak({ current: 4, todayLogged: true }));
    await renderWithClient(<StreakChip />);
    const chip = await screen.findByTestId("streak-chip");
    expect(chip.props.hitSlop).toEqual({ top: 5, bottom: 4 });
    expect(flat("streak-chip-face").minHeight).toBe(36);
    expect(flat("streak-chip").paddingBottom).toBe(3);
    expect(36 + 3 + 5 + 4).toBe(48);
  });

  it("renders nothing until the data arrives (no placeholder)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls = mockFetch(streak({ current: 4, todayLogged: true }));
    const real = globalThis.fetch;
    Object.defineProperty(globalThis, "fetch", {
      value: async (...args: Parameters<typeof fetch>) => {
        await gate;
        return real(...args);
      },
      configurable: true,
      writable: true,
    });
    await renderWithClient(<StreakChip />);
    expect(screen.queryByTestId("streak-chip")).toBeNull();
    expect(screen.queryByTestId("streak-chip-face")).toBeNull();
    expect(screen.queryByTestId("streak-coin", { includeHiddenElements: true })).toBeNull();
    release();
    expect(await screen.findByTestId("streak-chip")).toBeOnTheScreen();
    expect(calls).toHaveLength(1);
  });

  it("asks for the device's time zone", async () => {
    const resolved = Intl.DateTimeFormat.prototype.resolvedOptions;
    jest.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...resolved.call(this), timeZone: "Europe/Ljubljana" };
    });
    const calls = mockFetch(streak({ current: 4, todayLogged: true }));
    await renderWithClient(<StreakChip />);
    await screen.findByTestId("streak-chip");
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /api/streak?tz=Europe/Ljubljana"]);
  });

  it("is not rendered when the request fails, and shows no error", async () => {
    mockFetch({ "GET /api/streak": { status: 500, body: { error: "Something went wrong" } } });
    await renderWithClient(<StreakChip />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("streak-chip")).toBeNull();
    expect(screen.queryByText(/went wrong|couldn't|error/i)).toBeNull();
  });

  it("opens `Your streak` when pressed", async () => {
    mockFetch(streak({ current: 4, todayLogged: true }));
    await renderWithClient(<StreakChip />);
    expect(screen.queryByTestId("streak-sheet")).toBeNull();
    await fireEvent.press(await screen.findByTestId("streak-chip"));
    expect(await screen.findByTestId("streak-sheet")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Your streak" })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^streak-day/)).toHaveLength(7);
    expect(screen.getByText("4-day streak. Log one transaction a day to keep it going.")).toBeOnTheScreen();
  });
});
