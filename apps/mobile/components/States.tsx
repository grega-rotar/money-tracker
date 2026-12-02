import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import type { IoniconName } from "../lib/category-style";
import { useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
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

export function InlineRetry({ what, onRetry }: { what: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.retry, { backgroundColor: c.dangerSoft }]}>
      <Ionicons name="alert-circle" size={22} color={c.danger} />
      <Text style={[type.callout, { color: c.text, flex: 1 }]}>Couldn&apos;t load {what}.</Text>
      <Text accessibilityRole="button" onPress={onRetry} style={[type.callout, styles.retryButton, { color: c.danger }]}>
        Retry
      </Text>
    </View>
  );
}

export function EmptyState({
  message,
  hint,
  icon = "receipt-outline",
  art,
  action,
  onAction,
  children,
}: {
  message: string;
  hint?: string;
  icon?: IoniconName;
  /** Rendered in place of the icon circle (e.g. `<AiMark size={56} />`). */
  art?: ReactNode;
  action?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={styles.empty}>
      {art ?? (
        <View style={[styles.emptyIcon, { backgroundColor: c.primarySoft }]}>
          <Ionicons name={icon} size={30} color={c.primary} />
        </View>
      )}
      <Text style={[type.headline, { color: c.text, textAlign: "center" }]}>{message}</Text>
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
  retry: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.lg, paddingLeft: 16, paddingRight: 8, minHeight: 56 },
  retryButton: { fontWeight: "600", paddingHorizontal: 12, paddingVertical: 14 },
  empty: { gap: space.md, paddingVertical: space.x4, alignItems: "center" },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  emptyActions: { alignSelf: "stretch", gap: space.sm, marginTop: space.sm },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.lg, padding: 14, minHeight: 56 },
});
