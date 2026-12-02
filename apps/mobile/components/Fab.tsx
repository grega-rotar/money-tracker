import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useTheme } from "../lib/theme";
import { space } from "../lib/tokens";
import { PressableScale } from "./motion";

/** The floating add button. M16: slides away while scrolling down, back on scroll up. */
export function Fab({ onPress, accessibilityLabel, hidden }: { onPress: () => void; accessibilityLabel: string; hidden?: boolean }) {
  const { colors: c, elevation } = useTheme();
  const motion = useMotionEnabled();
  const y = useSharedValue(0);
  useEffect(() => {
    const to = hidden ? 96 : 0;
    y.value = motion ? withTiming(to, { duration: 200, easing: easings.inOut }) : to;
  }, [hidden, motion, y]);
  // On wide windows it sits at the right edge of the centred 720 column, not the window.
  const width = useWindowDimensions().width;
  const right = width >= 768 ? Math.max(16, (width - 720) / 2 + space.xxl) : 16;
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrap, { right }, style]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        scaleTo={0.95}
        style={[styles.fab, { backgroundColor: c.primary }, elevation("fab")]}
      >
        <Ionicons name="add" size={28} color={c.onPrimary} />
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", bottom: 16 },
  fab: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
});
