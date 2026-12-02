import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
import { Clink, type ClinkMood } from "./brand/Clink";
import { PressableScale } from "./motion";
import { Button, Card, ListGroup } from "./ui";

/** M10: a translucent band sweeping across its parent. Static under reduced motion. */
function Shimmer() {
  const c = useColors();
  const motion = useMotionEnabled();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!motion || !width) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(x);
  }, [motion, width, x]);
  const band = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.6 + x.value * width * 1.6 }, { skewX: "-20deg" }],
  }));
  if (!motion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? <Animated.View style={[styles.band, { width: width * 0.4, backgroundColor: c.skeletonHighlight }, band]} /> : null}
    </View>
  );
}

function Bone({ width, height = 12, round, style }: { width: DimensionValue; height?: number; round?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ width, height, borderRadius: round ? height / 2 : 6, backgroundColor: c.surface2 }, style]} />;
}

/** Skeleton rows shaped like list content while a list loads (no full-screen spinner). */
export function SkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      <ListGroup>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={styles.skeletonRow}>
            <Bone width={40} height={40} round />
            <View style={{ flex: 1, gap: 8 }}>
              <Bone width="60%" />
              <Bone width="35%" height={10} />
            </View>
            <Bone width="20%" />
          </View>
        ))}
      </ListGroup>
      <Shimmer />
    </View>
  );
}

/** A block placeholder: the hero number, a chart or a card. */
export function SkeletonBlock({ height = 120, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View accessibilityLabel="Loading" style={[{ height, borderRadius: radius.xl, backgroundColor: c.surface2, overflow: "hidden" }, style]}>
      <Shimmer />
    </View>
  );
}

/** A card with a few lines of placeholder text. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View accessibilityLabel="Loading">
      <Card>
        <Bone width="40%" height={10} />
        {Array.from({ length: lines }, (_, i) => (
          <Bone key={i} width={i === lines - 1 ? "55%" : "92%"} height={14} />
        ))}
      </Card>
      <Shimmer />
    </View>
  );
}

/** A load error: Clink oops, `Couldn't load {what}.` and a Retry button (PRD §8.10). */
export function InlineRetry({ what, onRetry }: { what: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View testID="inline-retry" style={styles.retry}>
      <Clink mood="oops" size={96} />
      <Text style={[type.headline, { color: c.text, textAlign: "center" }]}>Couldn&apos;t load {what}.</Text>
      <View style={{ alignSelf: "center" }}>
        <Button title="Retry" variant="secondary" size="md" fullWidth={false} onPress={onRetry} />
      </View>
    </View>
  );
}

/**
 * An empty list: Clink (sleepy by default) at 160, 120 under 360 width, the message, an
 * optional hint and a primary action when `onAction` is given (PRD §8.6, §8.9).
 */
export function EmptyState({
  message,
  hint,
  mood = "sleepy",
  size,
  art,
  action,
  onAction,
  children,
  testID,
}: {
  message: string;
  hint?: string;
  mood?: ClinkMood;
  /** Mascot size; defaults to 160 (120 under 360 width). */
  size?: number;
  /** Rendered in place of the mascot (e.g. `<AiMark size={56} />`). */
  art?: ReactNode;
  action?: string;
  onAction?: () => void;
  children?: ReactNode;
  testID?: string;
}) {
  const c = useColors();
  const { width } = useWindowDimensions();
  return (
    <View testID={testID} style={styles.empty}>
      {art ?? <Clink mood={mood} size={size ?? (width < 360 ? 120 : 160)} />}
      <Text style={[type.title2, { color: c.text, textAlign: "center" }]}>{message}</Text>
      {hint ? <Text style={[type.body, { color: c.muted, textAlign: "center" }]}>{hint}</Text> : null}
      {action && onAction ? (
        <View style={styles.emptyActions}>
          <Button title={action} onPress={onAction} />
          {children}
        </View>
      ) : (
        children
      )}
    </View>
  );
}

/** A tappable alert card, e.g. an expired bank connection. */
export function Banner({ text, onPress }: { text: string; onPress: () => void }) {
  const c = useColors();
  return (
    <PressableScale accessibilityRole="link" onPress={onPress} scaleTo={0.98} style={[styles.banner, { backgroundColor: c.dangerSoft }]}>
      <Ionicons name="alert-circle" size={22} color={c.danger} />
      <Text style={[type.callout, { color: c.danger, fontWeight: "600", flex: 1 }]}>{text}</Text>
      <Ionicons name="chevron-forward" size={18} color={c.danger} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", top: -20, bottom: -20 },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: 12, height: 64, paddingHorizontal: 16 },
  retry: { gap: space.md, paddingVertical: space.xxl, alignItems: "center" },
  empty: { gap: space.md, paddingVertical: space.x4, alignItems: "center", alignSelf: "center", width: "100%", maxWidth: 320 },
  emptyActions: { alignSelf: "stretch", gap: space.sm, marginTop: space.sm },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.lg, padding: 14, minHeight: 56 },
});
