import * as Haptics from "expo-haptics";
import { createContext, createElement, useContext, type ReactNode } from "react";
import { Platform } from "react-native";
import { Easing, useReducedMotion } from "react-native-reanimated";
import { getPrefs, usePrefs } from "./prefs";

/** Durations in ms (PRD §8.5). */
export const durations = {
  press: 60,
  fast: 150,
  base: 220,
  slow: 450,
  count: 600,
  countMonth: 400,
  ring: 700,
  celebrate: 2200,
  /** Auth heading masked line-rise (PRD UI-014). */
  rise: 1050,
} as const;

/** Cubic-bezier control points behind `easings` (PRD §8.5). */
export const curves = {
  out: [0.2, 0, 0, 1],
  in: [0.3, 0, 1, 1],
  inOut: [0.4, 0, 0.2, 1],
  /** The check and badge "snap". */
  overshoot: [0.34, 1.56, 0.64, 1],
  /** Masked line-rise (Armirana `lineUp`). */
  rise: [0.16, 1, 0.3, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export const easings = {
  out: Easing.bezier(...curves.out),
  in: Easing.bezier(...curves.in),
  inOut: Easing.bezier(...curves.inOut),
  overshoot: Easing.bezier(...curves.overshoot),
  rise: Easing.bezier(...curves.rise),
};

export const springs = {
  press: { damping: 20, stiffness: 300 },
  /** Chunky release overshoot. */
  release: { damping: 14, stiffness: 420, mass: 0.6 },
  /** Tab icon, Clink cheer jump. */
  bounce: { damping: 9, stiffness: 260 },
  /** New row, amount digit, AiMark done core. */
  pop: { damping: 10, stiffness: 300 },
  sheet: { damping: 26, stiffness: 260 },
} as const;

const IS_TEST = process.env.NODE_ENV === "test";

const MotionContext = createContext<boolean | undefined>(undefined);

/** Forces `useMotionEnabled()` for its subtree (tests use `value={true}` to see motion). */
export function MotionOverride({ value, children }: { value?: boolean; children?: ReactNode }) {
  return createElement(MotionContext.Provider, { value }, children);
}

/**
 * False when the in-app "Reduce motion" pref is on, when the OS asks for reduced
 * motion, and always under Jest. Components then render their end state at once:
 * final numbers, full bars, no movement. The pref wins over everything; otherwise a
 * `MotionOverride` above the caller wins over the OS and Jest.
 */
export function useMotionEnabled(): boolean {
  const reduced = useReducedMotion();
  const override = useContext(MotionContext);
  const { reduceMotion } = usePrefs();
  if (reduceMotion) return false;
  if (override !== undefined) return override;
  return !IS_TEST && !reduced;
}

/** Stagger delay for the first ten list items on first load. */
export function staggerDelay(index: number | undefined, step = 30): number {
  return index === undefined ? 0 : Math.min(index, 9) * step;
}

/** Native only, and only while the Haptics pref is on (PRD FR-4). */
const native = () => Platform.OS !== "web" && getPrefs().haptics;
const ignore = () => undefined;

/** Native-only haptics (PRD FR-4). Web, and the Haptics pref off, do nothing. */
export const haptics = {
  selection() {
    if (native()) void Haptics.selectionAsync().catch(ignore);
  },
  success() {
    if (native()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore);
  },
  warning() {
    if (native()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(ignore);
  },
  error() {
    if (native()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(ignore);
  },
  impactLight() {
    if (native()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
  },
  impactMedium() {
    if (native()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(ignore);
  },
};
