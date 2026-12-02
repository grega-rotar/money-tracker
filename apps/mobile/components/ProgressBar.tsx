import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius } from "../lib/tokens";

export type ProgressStatus = "ok" | "warning" | "over";

/**
 * A budget bar. The fill keeps a static `width: "<p>%"` (tests read it) and grows in
 * with an animated scaleX from the left (M6).
 */
export function ProgressBar({
  percent,
  status = "ok",
  label,
  index = 0,
  height = 10,
  fillTestID,
}: {
  percent: number;
  status?: ProgressStatus;
  label: string;
  index?: number;
  height?: number;
  fillTestID?: string;
}) {
  const c = useColors();
  const motion = useMotionEnabled();
  const p = Math.max(0, Math.min(100, percent));
  const color = status === "over" ? c.danger : status === "warning" ? c.warning : c.primary;
  const grow = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return;
    grow.value = 0;
    grow.value = withDelay(index * 40, withTiming(1, { duration: 500, easing: easings.out }));
  }, [motion, grow, index, p]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: p }}
      style={[styles.track, { height, backgroundColor: c.surface2 }]}
    >
      <Animated.View testID={fillTestID} style={[styles.fill, { width: `${p}%`, backgroundColor: color }, motion ? animated : null]} />
      {status === "over" ? <View style={[styles.cap, { backgroundColor: c.danger }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radius.pill, overflow: "hidden", width: "100%" },
  fill: { height: "100%", borderRadius: radius.pill, transformOrigin: "left" },
  cap: { position: "absolute", right: 0, top: 0, bottom: 0, width: 2 },
});
