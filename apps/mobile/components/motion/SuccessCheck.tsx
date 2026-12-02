import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { easings, springs, useMotionEnabled } from "../../lib/motion";
import { useColors } from "../../lib/theme";

/** M20: a green circle springs in, then the check is revealed left to right. */
export function SuccessCheck({ size = 64 }: { size?: number }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const circle = useSharedValue(motion ? 0 : 1);
  const check = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return;
    circle.value = withSpring(1, springs.press);
    check.value = withDelay(180, withTiming(1, { duration: 250, easing: easings.out }));
  }, [motion, circle, check]);
  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: circle.value }], opacity: Math.min(1, circle.value * 1.5) }));
  const checkStyle = useAnimatedStyle(() => ({ width: `${check.value * 100}%` }));
  return (
    <Animated.View
      testID="success-check"
      accessible={false}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.incomeSoft, alignItems: "center", justifyContent: "center" },
        motion ? circleStyle : null,
      ]}
    >
      <View style={{ width: size * 0.5, height: size * 0.5 }}>
        <Animated.View style={[{ height: "100%", overflow: "hidden" }, motion ? checkStyle : { width: "100%" }]}>
          <Ionicons name="checkmark" size={size * 0.5} color={c.income} style={{ width: size * 0.5 }} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}
