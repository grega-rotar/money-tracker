import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { MotionOverride } from "../lib/motion";
import { palette } from "../lib/theme";
import { ProgressBar } from "./ProgressBar";

const L = palette.light;
const hidden = { includeHiddenElements: true } as const;
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style) ?? {};

afterEach(() => jest.restoreAllMocks());

describe("ProgressBar (PRD playful redesign UI-011, §8.6)", () => {
  it.each([
    [80, "ok", "80%", L.fillOk, "#0B8F68"],
    [127, "over", "100%", L.fillOver, "#E0283A"],
    [74, "warning", "74%", L.fillWatch, "#A87400"],
  ] as const)("percent %s (%s) keeps the static width %s and fills %s", async (percent, status, width, token, hex) => {
    await render(<ProgressBar percent={percent} status={status} label="Bar" fillTestID="budget-bar-fill" />);
    const fill = flat("budget-bar-fill");
    expect(fill.width).toBe(width);
    expect(fill.backgroundColor).toBe(token);
    expect(token).toBe(hex);
  });

  it("has a 14 minHeight pill track in primarySoft", async () => {
    await render(<ProgressBar percent={50} label="Bar" />);
    const track = StyleSheet.flatten(screen.getByLabelText("Bar").props.style);
    expect(track.minHeight).toBe(14);
    expect(track.height).toBeUndefined();
    expect(track.borderRadius).toBe(999);
    expect(track.backgroundColor).toBe(L.primarySoft);
  });

  it("renders a 2×20 primary pace tick at the given left percent", async () => {
    await render(<ProgressBar percent={50} label="Bar" pace={(15 * 100) / 31} />);
    const tick = flat("budget-pace-tick");
    expect(tick.left).toBe("48.38709677419355%");
    expect(tick.width).toBe(2);
    expect(tick.height).toBe(20);
    expect(tick.backgroundColor).toBe(L.primary);
  });

  it("renders no pace tick without a pace", async () => {
    await render(<ProgressBar percent={50} label="Bar" />);
    expect(screen.queryByTestId("budget-pace-tick", hidden)).toBeNull();
  });

  it("with motion on, an over fill wobbles once after the grow: translateX 6, -6, 4, -4, 0 at 60 ms each", async () => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    const timing = jest.spyOn(Reanimated, "withTiming");
    const delay = jest.spyOn(Reanimated, "withDelay");
    const repeat = jest.spyOn(Reanimated, "withRepeat");
    await render(
      <MotionOverride value>
        <ProgressBar percent={127} status="over" label="Bar" index={2} fillTestID="fill" />
      </MotionOverride>,
    );
    expect(seq).toHaveBeenCalledTimes(1);
    expect(seq.mock.calls[0]).toHaveLength(5);
    const wobble = timing.mock.calls.filter((c) => c[1]?.duration === 60);
    expect(wobble.map((c) => c[0])).toEqual([6, -6, 4, -4, 0]);
    // Grow: delay index*40 then 500 ms; the wobble starts when the grow ends.
    expect(timing.mock.calls.some((c) => c[0] === 1 && c[1]?.duration === 500)).toBe(true);
    expect(delay.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining([80, 580]));
    expect(repeat).not.toHaveBeenCalled();
  });

  it.each(["ok", "warning"] as const)("with motion on, a %s fill does not wobble", async (status) => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    await render(
      <MotionOverride value>
        <ProgressBar percent={50} status={status} label="Bar" />
      </MotionOverride>,
    );
    expect(seq).not.toHaveBeenCalled();
  });

  it("with motion off, an over fill does not wobble", async () => {
    const seq = jest.spyOn(Reanimated, "withSequence");
    await render(<ProgressBar percent={127} status="over" label="Bar" />);
    expect(seq).not.toHaveBeenCalled();
  });
});
