import { useState, type ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs, useMotionEnabled } from "../../lib/motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, "style" | "children"> & {
  /** 0.97 buttons, 0.99 rows, 0.95 tiles, pills and the FAB. */
  scaleTo?: number;
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: { pressed: boolean }) => ReactNode);
};

/** M1: a Pressable that springs down a little while held, so every tap feels registered. */
export function PressableScale({ scaleTo = 0.97, style, children, onPressIn, onPressOut, disabled, ...rest }: PressableScaleProps) {
  const motion = useMotionEnabled();
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const resolved = typeof style === "function" ? style({ pressed }) : style;
  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        if (motion) scale.set(withSpring(scaleTo, springs.press));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        if (motion) scale.set(withSpring(1, springs.press));
        onPressOut?.(e);
      }}
      style={[resolved, motion ? animated : null]}
      {...rest}
    >
      {typeof children === "function" ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}
