import { useEffect } from "react";
import { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { useMotionEnabled } from "../../lib/motion";

/** Error shake (PRD §8.5): ±6 px over 400 ms, in six equal steps that settle at 0. */
export const SHAKE_STEPS = [-6, 6, -6, 6, -3, 0] as const;
export const SHAKE_MS = 400;

/**
 * Shakes sideways each time `trigger` changes to a truthy value, motion only (the error
 * text and haptic stay without it). Returns the animated style, or null with motion off.
 */
export function useShake(trigger: unknown) {
  const motion = useMotionEnabled();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!trigger || !motion) return;
    const step = { duration: SHAKE_MS / SHAKE_STEPS.length };
    x.value = withSequence(...SHAKE_STEPS.map((to) => withTiming(to, step)));
  }, [trigger, motion, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return motion ? style : null;
}
