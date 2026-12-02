import { useEffect, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { durations, easings, staggerDelay, useMotionEnabled } from "../../lib/motion";

/**
 * M2/M3: content fades in and rises 8 dp. Pass `index` for list items: the first ten
 * stagger 30 ms apart. With motion off it renders in place at once.
 */
export function FadeIn({
  children,
  index,
  delay = 0,
  offset = 8,
  duration = durations.base,
  style,
  testID,
}: {
  children: ReactNode;
  index?: number;
  delay?: number;
  offset?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const motion = useMotionEnabled();
  const progress = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return;
    progress.value = withDelay(delay + staggerDelay(index), withTiming(1, { duration, easing: easings.out }));
  }, [motion, progress, delay, index, duration]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * offset }],
  }));
  return (
    <Animated.View testID={testID} style={[style, motion ? animated : null]}>
      {children}
    </Animated.View>
  );
}
