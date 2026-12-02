import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius } from "../lib/tokens";

export type ProgressStatus = "ok" | "warning" | "over";

const GROW_MS = 500;
const WOBBLE = [6, -6, 4, -4, 0];
const WOBBLE_MS = 60;

/**
 * A budget bar (PRD playful redesign §8.6 ProgressBar). The fill keeps a static
 * `width: "<p>%"` (tests read it), coloured by the API `status`, and grows in with an
 * animated scaleX from the left; an over fill then wobbles once. `pace` (0..100, the
 * share of the month elapsed) draws the pace tick; callers pass it for the current month only.
 */
export function ProgressBar({
  percent,
  status = "ok",
  label,
  index = 0,
  height = 14,
  fillTestID,
  pace,
}: {
  percent: number;
  status?: ProgressStatus;
  label: string;
  index?: number;
  /** The track's minHeight. */
  height?: number;
  fillTestID?: string;
  pace?: number;
}) {
  const c = useColors();
  const motion = useMotionEnabled();
  const p = Math.max(0, Math.min(100, percent));
  const color = status === "over" ? c.fillOver : status === "warning" ? c.fillWatch : c.fillOk;
  const grow = useSharedValue(motion ? 0 : 1);
  const shake = useSharedValue(0);
  const over = status === "over";
  useEffect(() => {
    if (!motion) return;
    const delay = index * 40;
    grow.value = 0;
    grow.value = withDelay(delay, withTiming(1, { duration: GROW_MS, easing: easings.out }));
    if (over) {
      shake.value = withDelay(delay + GROW_MS, withSequence(...WOBBLE.map((x) => withTiming(x, { duration: WOBBLE_MS }))));
    }
  }, [motion, grow, shake, index, p, over]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { scaleX: grow.value }] }));
  return (
    <View style={styles.wrap}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: p }}
        style={[styles.track, { minHeight: height, backgroundColor: c.primarySoft }]}
      >
        <Animated.View testID={fillTestID} style={[styles.fill, { width: `${p}%`, backgroundColor: color }, motion ? animated : null]} />
        {over ? <View style={[styles.cap, { backgroundColor: c.danger }]} /> : null}
      </View>
      {pace !== undefined ? (
        <View
          testID="budget-pace-tick"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          pointerEvents="none"
          style={[styles.tick, { left: `${Math.max(0, Math.min(100, pace))}%`, backgroundColor: c.primary }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", justifyContent: "center" },
  track: { borderRadius: radius.pill, overflow: "hidden", width: "100%" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, transformOrigin: "left" },
  cap: { position: "absolute", right: 0, top: 0, bottom: 0, width: 2 },
  tick: { position: "absolute", top: "50%", width: 2, height: 20, marginTop: -10, marginLeft: -1, borderRadius: 1 },
});
