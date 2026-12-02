import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { durations, easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { lip, space } from "../lib/tokens";
import { Chunky } from "./Chunky";

const SIZE = 64;
const RADIUS = 22;

/**
 * The floating add button: a 64 Grape face on a 5 dp lip (PRD §8.6). Slides away while
 * scrolling down and back on scroll up; with reduced motion it fades instead.
 */
export function Fab({ onPress, accessibilityLabel, hidden }: { onPress: () => void; accessibilityLabel: string; hidden?: boolean }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const t = useSharedValue(hidden ? 1 : 0);
  useEffect(() => {
    const to = hidden ? 1 : 0;
    t.value = withTiming(to, { duration: motion ? durations.base : durations.fast, easing: easings.inOut });
  }, [hidden, motion, t]);
  // On wide windows it sits at the right edge of the centred 720 column, not the window.
  const width = useWindowDimensions().width;
  const right = width >= 768 ? Math.max(16, (width - 720) / 2 + space.xxl) : 16;
  const style = useAnimatedStyle(() => (motion ? { transform: [{ translateY: t.value * 96 }] } : { opacity: 1 - t.value }));
  return (
    <Animated.View pointerEvents={hidden ? "none" : "box-none"} style={[styles.wrap, { right }, style]}>
      <Chunky
        testID="fab"
        faceTestID="fab-face"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        lipColor={c.primaryLip}
        depth={lip.fab}
        radius={RADIUS}
        faceStyle={[styles.face, { backgroundColor: c.primary }]}
      >
        <Ionicons testID="fab-icon" name="add" size={28} color={c.onPrimary} />
      </Chunky>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", bottom: 16 },
  face: { width: SIZE, minHeight: SIZE, alignItems: "center", justifyContent: "center" },
});
