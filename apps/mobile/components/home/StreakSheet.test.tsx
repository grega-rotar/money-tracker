import { STREAK_DAYS } from "@money/core/fixtures/streak";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { palette } from "../../lib/theme";
import { StreakSheet } from "./StreakSheet";

const L = palette.light;
const flat = (el: { props: Record<string, unknown> }) => StyleSheet.flatten(el.props.style as never) ?? {};
const open = (current: number, todayLogged: boolean, onClose = jest.fn()) =>
  render(<StreakSheet visible onClose={onClose} streak={{ current, todayLogged, today: "2026-11-20", days: STREAK_DAYS }} />);

describe("StreakSheet", () => {
  it("is the `Your streak` sheet with 7 labelled day circles, today last", async () => {
    await open(4, true);
    expect(screen.getByTestId("streak-sheet")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Your streak" })).toBeOnTheScreen();
    const days = screen.getAllByTestId(/^streak-day/);
    expect(days.map((d) => d.props.accessibilityLabel)).toEqual([
      "Sat 14 Nov, not logged",
      "Sun 15 Nov, not logged",
      "Mon 16 Nov, not logged",
      "Tue 17 Nov, logged",
      "Wed 18 Nov, logged",
      "Thu 19 Nov, logged",
      "Fri 20 Nov, logged",
    ]);
    expect(days[6]!.props.testID).toBe("streak-day-today");
    expect(days.slice(0, 6).every((d) => d.props.testID === "streak-day")).toBe(true);
    expect(screen.getByTestId("streak-day-today")).toBe(days[6]);
  });

  it("draws logged days Gold with a check, other days surface2 with an outlineStrong ring, 36 px", async () => {
    await open(4, true);
    const days = screen.getAllByTestId(/^streak-day/);
    expect(flat(days[0]!)).toMatchObject({ width: 36, height: 36, borderRadius: 18, backgroundColor: L.surface2, borderWidth: 2, borderColor: L.outlineStrong });
    expect(flat(days[3]!)).toMatchObject({ width: 36, height: 36, backgroundColor: L.gold });
    expect(screen.getAllByTestId("streak-check", { includeHiddenElements: true })).toHaveLength(4);
    expect(screen.getAllByText(/^(Sat|Sun|Mon|Tue|Wed|Thu|Fri)$/, { includeHiddenElements: true })).toHaveLength(7);
  });

  it("marks a pending today with a dashed primary border", async () => {
    const days = STREAK_DAYS.map((d) => (d.date === "2026-11-20" ? { ...d, logged: false } : d));
    await render(<StreakSheet visible onClose={jest.fn()} streak={{ current: 3, todayLogged: false, today: "2026-11-20", days }} />);
    const today = screen.getByTestId("streak-day-today");
    expect(today.props.accessibilityLabel).toBe("Fri 20 Nov, not logged");
    expect(flat(today)).toMatchObject({ borderWidth: 2, borderStyle: "dashed", borderColor: L.primary, backgroundColor: L.surface2 });
  });

  it("uses the logged-today copy", async () => {
    await open(4, true);
    expect(screen.getByText("4-day streak. Log one transaction a day to keep it going.")).toBeOnTheScreen();
  });

  it("uses the keep-it copy when today is not logged and n > 0", async () => {
    await open(4, false);
    expect(screen.getByText("Log something today to keep your 4-day streak.")).toBeOnTheScreen();
  });

  it("uses the start copy at 0", async () => {
    await open(0, false);
    expect(screen.getByText("Log a transaction today to start a streak.")).toBeOnTheScreen();
  });

  it("closes with the Close button", async () => {
    const onClose = jest.fn();
    await open(4, true, onClose);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});
