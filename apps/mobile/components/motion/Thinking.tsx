import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { AiMark } from "../brand/AiMark";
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
 * M18/M19: the AI is working. `ai` shows the thinking `AiMark`; `dots` are typing dots.
 * Under reduced motion both stay still.
 */
export function Thinking({ variant = "ai", size = 56, label }: { variant?: "ai" | "dots"; size?: number; label?: string }) {
  const c = useColors();
  const motion = useMotionEnabled();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label ?? "Working"} style={styles.wrap}>
      {variant === "dots" ? (
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <Dot key={i} index={i} color={c.muted} motion={motion} />
          ))}
        </View>
      ) : (
        <AiMark size={size} state="thinking" decorative={Boolean(label)} />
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
