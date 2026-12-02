import { useState, type ReactNode } from "react";
import { Platform, Pressable, type Insets, type LayoutChangeEvent, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { durations, haptics, springs, useMotionEnabled } from "../lib/motion";
import { palette } from "../lib/theme";

/** Web only: the keyboard focus ring for chunky pressables (PRD §8.6 state matrix). */
export function installFocusRing() {
  if (Platform.OS !== "web" || typeof document === "undefined" || document.getElementById("chunky-focus-ring")) return;
  const el = document.createElement("style");
  el.id = "chunky-focus-ring";
  // `data-focusring` marks other pressables that want the same ring (transaction rows).
  const rule = (color: string) =>
    `[data-chunky]:focus-visible,[data-focusring]:focus-visible{outline:3px solid ${color} !important;outline-offset:2px !important;}`;
  el.textContent = `${rule(palette.light.primary)}@media (prefers-color-scheme: dark){${rule(palette.dark.primaryText)}}`;
  document.head.appendChild(el);
}
installFocusRing();

export type ChunkyHaptic = "selection" | "impactMedium" | "none";

export type ChunkyProps = Omit<PressableProps, "style" | "children" | "hitSlop"> & {
  /** Lip colour; `null` draws no lip (flat pressables, disabled state). */
  lipColor: string | null;
  /** Lip depth in dp (PRD §8.4). Kept as transparent space when there is no lip, so heights don't jump. */
  depth: number;
  /** How far the face moves down while pressed. Defaults to `depth`. */
  pressDepth?: number;
  radius: number;
  faceStyle?: StyleProp<ViewStyle>;
  /** Extra style for the lip container (outer layout: flex, alignSelf, margins). */
  style?: StyleProp<ViewStyle>;
  /** Face style while pressed (ghost and plain variants change their background instead of moving). */
  pressedFaceStyle?: StyleProp<ViewStyle>;
  faceTestID?: string;
  haptic?: ChunkyHaptic;
  hitSlop?: Insets | number;
  onFaceLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
};

/**
 * Face + lip construction (PRD FR-3): a solid lip under the face; pressing moves the face
 * down by the lip depth in 60 ms and the lip disappears, releasing springs back with
 * `springs.release` (a plain 60 ms timing with reduced motion).
 */
export function Chunky({
  lipColor,
  depth,
  pressDepth,
  radius,
  faceStyle,
  style,
  pressedFaceStyle,
  faceTestID,
  haptic = "selection",
  disabled,
  onPressIn,
  onPressOut,
  onFaceLayout,
  children,
  ...rest
}: ChunkyProps) {
  const motion = useMotionEnabled();
  const [pressed, setPressed] = useState(false);
  const y = useSharedValue(0);
  const travel = lipColor ? (pressDepth ?? depth) : 0;
  // Quarter-pixel steps: the face lands exactly on the lip depth and on 0, instead of
  // creeping at sub-pixel offsets while the release spring settles.
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: Math.round(y.value * 4) / 4 + 0 }] }));
  return (
    <Pressable
      disabled={disabled}
      onPressIn={(e) => {
        if (disabled) return;
        setPressed(true);
        if (haptic === "selection") haptics.selection();
        else if (haptic === "impactMedium") haptics.impactMedium();
        if (travel) y.set(withTiming(travel, { duration: durations.press, easing: Easing.out(Easing.quad) }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        if (travel) y.set(motion ? withSpring(0, springs.release) : withTiming(0, { duration: durations.press }));
        onPressOut?.(e);
      }}
      {...({ dataSet: { chunky: "" } } as object)}
      {...rest}
      style={[{ borderRadius: radius, paddingBottom: depth, backgroundColor: lipColor && !pressed ? lipColor : "transparent" }, style]}
    >
      <Animated.View testID={faceTestID} onLayout={onFaceLayout} style={[{ borderRadius: radius }, faceStyle, pressed ? pressedFaceStyle : null, face]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
