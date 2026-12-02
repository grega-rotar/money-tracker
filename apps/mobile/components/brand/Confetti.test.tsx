import { act, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { durations, MotionOverride } from "../../lib/motion";
import { Confetti, CONFETTI_COUNT } from "./Confetti";

const hidden = { includeHiddenElements: true } as const;

const setOS = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true });

describe("Confetti", () => {
  const os = Platform.OS;
  afterEach(() => {
    setOS(os);
    jest.useRealTimers();
  });

  it("renders 60 particles on iOS with motion on", async () => {
    setOS("ios");
    await render(
      <MotionOverride value={true}>
        <Confetti />
      </MotionOverride>,
    );
    expect(CONFETTI_COUNT.native).toBe(60);
    expect(screen.getByTestId("confetti", hidden).children).toHaveLength(60);
  });

  it("caps the burst at 40 particles on web", async () => {
    setOS("web");
    await render(
      <MotionOverride value={true}>
        <Confetti />
      </MotionOverride>,
    );
    expect(screen.getByTestId("confetti", hidden).children).toHaveLength(40);
  });

  it("is decorative and never takes touches", async () => {
    await render(
      <MotionOverride value={true}>
        <Confetti />
      </MotionOverride>,
    );
    const root = screen.getByTestId("confetti", hidden);
    expect(root.props.pointerEvents).toBe("none");
    expect(root.props.accessible).toBe(false);
    expect(root.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("unmounts after durations.celebrate (2200 ms) and calls onDone", async () => {
    jest.useFakeTimers();
    const onDone = jest.fn();
    await render(
      <MotionOverride value={true}>
        <Confetti onDone={onDone} />
      </MotionOverride>,
    );
    expect(durations.celebrate).toBe(2200);
    await act(async () => {
      jest.advanceTimersByTime(2199);
    });
    expect(screen.getByTestId("confetti", hidden)).toBeOnTheScreen();
    expect(onDone).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId("confetti", hidden)).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("renders nothing with motion off", async () => {
    await render(<Confetti />);
    expect(screen.queryByTestId("confetti", hidden)).toBeNull();
  });
});
