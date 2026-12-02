import { act, render, screen } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { createElement } from "react";
import { Platform, Text } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { curves, durations, easings, haptics, MotionOverride, springs, useMotionEnabled } from "./motion";
import { resetPrefsCache, setPref } from "./prefs";

const secureStore = jest.requireMock("expo-secure-store") as { __store: Map<string, string> };
afterEach(() => {
  secureStore.__store.clear();
  resetPrefsCache();
});

describe("motion tokens (PRD §8.5)", () => {
  it("exports the durations", () => {
    expect(durations).toEqual({ press: 60, fast: 150, base: 220, slow: 450, count: 600, countMonth: 400, ring: 700, celebrate: 2200, rise: 1050 });
  });

  it("exports the springs", () => {
    expect(springs).toEqual({
      press: { damping: 20, stiffness: 300 },
      release: { damping: 14, stiffness: 420, mass: 0.6 },
      bounce: { damping: 9, stiffness: 260 },
      pop: { damping: 10, stiffness: 300 },
      sheet: { damping: 26, stiffness: 260 },
    });
  });

  it("exports out, in, inOut, the overshoot and the line-rise curve", () => {
    expect(Object.keys(easings).sort()).toEqual(["in", "inOut", "out", "overshoot", "rise"]);
    for (const e of Object.values(easings)) expect(typeof e).toBe("function");
  });

  it("builds the curves from the PRD control points", () => {
    expect(curves).toEqual({
      out: [0.2, 0, 0, 1],
      in: [0.3, 0, 1, 1],
      inOut: [0.4, 0, 0.2, 1],
      overshoot: [0.34, 1.56, 0.64, 1],
      rise: [0.16, 1, 0.3, 1],
    });
  });
});

function Probe() {
  return createElement(Text, null, useMotionEnabled() ? "motion on" : "motion off");
}

describe("useMotionEnabled", () => {
  it("is off under Jest", async () => {
    await render(createElement(Probe));
    expect(screen.getByText("motion off")).toBeOnTheScreen();
  });

  it("returns the MotionOverride value when one is set", async () => {
    await render(createElement(MotionOverride, { value: true }, createElement(Probe)));
    expect(screen.getByText("motion on")).toBeOnTheScreen();
  });

  it("an override of false wins too", async () => {
    await render(createElement(MotionOverride, { value: false }, createElement(Probe)));
    expect(screen.getByText("motion off")).toBeOnTheScreen();
  });

  it("returns false with the Reduce motion pref on, even when the OS setting is off (and motion is forced on)", async () => {
    expect(useReducedMotion()).toBe(false); // OS reduced motion is off in the mock
    await render(createElement(MotionOverride, { value: true }, createElement(Probe)));
    expect(screen.getByText("motion on")).toBeOnTheScreen();
    await act(() => setPref("reduceMotion", true));
    expect(screen.getByText("motion off")).toBeOnTheScreen();
    await act(() => setPref("reduceMotion", false));
    expect(screen.getByText("motion on")).toBeOnTheScreen();
  });

  it("reads a stored Reduce motion pref on first render", async () => {
    secureStore.__store.set("prefs.v1", JSON.stringify({ haptics: true, reduceMotion: true }));
    resetPrefsCache();
    await render(createElement(MotionOverride, { value: true }, createElement(Probe)));
    expect(screen.getByText("motion off")).toBeOnTheScreen();
  });
});

describe("haptics", () => {
  const original = Platform.OS;
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: original, configurable: true });
    jest.clearAllMocks();
  });
  const setOS = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true });

  const cases: [keyof typeof haptics, () => void][] = [
    ["selection", () => expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1)],
    ["success", () => expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success)],
    ["warning", () => expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning)],
    ["error", () => expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Error)],
    ["impactLight", () => expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light)],
    ["impactMedium", () => expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium)],
  ];

  it.each(cases)("%s calls expo-haptics once on iOS", (name, check) => {
    setOS("ios");
    haptics[name]();
    check();
    const calls =
      (Haptics.selectionAsync as jest.Mock).mock.calls.length +
      (Haptics.notificationAsync as jest.Mock).mock.calls.length +
      (Haptics.impactAsync as jest.Mock).mock.calls.length;
    expect(calls).toBe(1);
  });

  it.each(cases.map(([n]) => n))("%s does nothing on web", (name) => {
    setOS("web");
    haptics[name]();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it.each(cases.map(([n]) => n))("%s does nothing on iOS with the Haptics pref off", (name) => {
    setOS("ios");
    setPref("haptics", false);
    haptics[name]();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
