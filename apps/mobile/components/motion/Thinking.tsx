import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { easings, useMotionEnabled } from "../../lib/motion";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";

function Dot({ index, color, motion }: { index: number; color: string; motion: boolean }) {
  const o = useSharedValue(motion ? 0.3 : 1);
  useEffect(() => {
    if (!motion) return;
    o.value = withDelay(index * 150, withRepeat(withTiming(1, { duration: 450, easing: easings.inOut }), -1, true));
    return () => cancelAnimation(o);
  }, [motion, o, index]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

/**
 * M18/M19: the AI is working. `sparkles` pulses gently; `dots` are typing dots.
 * Under reduced motion both stay still.
 */
export function Thinking({ variant = "sparkles", size = 28, label }: { variant?: "sparkles" | "dots"; size?: number; label?: string }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!motion || variant !== "sparkles") return;
    t.value = withRepeat(withTiming(1, { duration: 900, easing: easings.inOut }), -1, true);
    return () => cancelAnimation(t);
  }, [motion, t, variant]);
  const pulse = useAnimatedStyle(() => ({ opacity: 0.7 + 0.3 * t.value, transform: [{ scale: 1 + 0.08 * t.value }] }));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? "Working"} style={styles.wrap}>
      {variant === "dots" ? (
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <Dot key={i} index={i} color={c.muted} motion={motion} />
          ))}
        </View>
      ) : (
        <Animated.View
          style={[
            { width: size * 2, height: size * 2, borderRadius: size, backgroundColor: c.aiSoft, alignItems: "center", justifyContent: "center" },
            motion ? pulse : null,
          ]}
        >
          <Ionicons name="sparkles" size={size} color={c.ai} />
        </Animated.View>
      )}
      {label ? <Text style={[type.callout, { color: c.muted, textAlign: "center" }]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 12 },
  dots: { flexDirection: "row", gap: 6, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
