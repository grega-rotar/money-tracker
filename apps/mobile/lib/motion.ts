import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { Easing, useReducedMotion } from "react-native-reanimated";

export const durations = { fast: 150, base: 220, slow: 450, count: 600, countMonth: 400 } as const;

export const easings = {
  out: Easing.bezier(0.2, 0, 0, 1),
  in: Easing.bezier(0.3, 0, 1, 1),
  inOut: Easing.bezier(0.4, 0, 0.2, 1),
};

export const springs = {
  press: { damping: 20, stiffness: 300 },
  sheet: { damping: 26, stiffness: 260 },
} as const;

const IS_TEST = process.env.NODE_ENV === "test";

/**
 * False when the OS asks for reduced motion, and always under Jest. Components then
 * render their end state at once: final numbers, full bars, no movement.
 */
export function useMotionEnabled(): boolean {
  const reduced = useReducedMotion();
  return !IS_TEST && !reduced;
}

/** Stagger delay for the first ten list items on first load. */
export function staggerDelay(index: number | undefined, step = 30): number {
  return index === undefined ? 0 : Math.min(index, 9) * step;
}

export const haptics = {
  selection() {
    if (Platform.OS !== "web") void Haptics.selectionAsync().catch(() => undefined);
  },
  success() {
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  },
};
