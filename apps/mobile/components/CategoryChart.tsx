import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMoney } from "@money/core";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import type { CategoryTotal } from "../lib/types";
import { MerchantAvatar } from "./MerchantAvatar";
import { FadeIn, PressableScale } from "./motion";

/**
 * Spending by category as one stacked bar (2px gaps between segments) plus tappable
 * category rows in the same order. Colour follows the category; Uncategorised is grey.
 * M7: the bar grows in from the left, then the rows fade in one after another.
 */
export function CategoryChart({
  items,
  currency,
  onSelect,
  icons,
}: {
  items: CategoryTotal[];
  currency: string;
  onSelect: (item: CategoryTotal) => void;
  /** Category id → icon name, for the row avatars. */
  icons?: Record<string, string>;
}) {
  const c = useColors();
  const motion = useMotionEnabled();
  const total = items.reduce((s, i) => s + i.amount, 0) || 1;
  const colorOf = (i: CategoryTotal) => i.color ?? c.transfer;
  const grow = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return;
    grow.value = 0;
    grow.value = withTiming(1, { duration: 450, easing: easings.out });
  }, [motion, grow, items]);
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  return (
    <View style={{ gap: 8 }}>
      <Animated.View
        accessibilityRole="image"
        accessibilityLabel="Spending by category"
        style={[styles.bar, motion ? barStyle : null]}
      >
        {items.map((i, idx) => (
          <Pressable
            key={i.categoryId ?? "none"}
            testID="category-segment"
            // Too small for a 48dp target: screen readers and Tab use the legend rows below.
            accessible={false}
            focusable={false}
            importantForAccessibility="no"
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => onSelect(i)}
            style={[
              styles.segment,
              {
                flexGrow: i.amount / total,
                backgroundColor: colorOf(i),
                marginLeft: idx === 0 ? 0 : 2,
                borderTopLeftRadius: idx === 0 ? 7 : 2,
                borderBottomLeftRadius: idx === 0 ? 7 : 2,
                borderTopRightRadius: idx === items.length - 1 ? 7 : 2,
                borderBottomRightRadius: idx === items.length - 1 ? 7 : 2,
              },
            ]}
          />
        ))}
      </Animated.View>
      <View>
        {items.map((i, idx) => {
          const share = i.amount / total;
          return (
            <FadeIn key={i.categoryId ?? "none"} index={idx} delay={motion ? 200 : 0}>
              {idx > 0 ? <View style={[styles.hairline, { backgroundColor: c.outline }]} /> : null}
              <PressableScale
                testID="category-legend-item"
                accessibilityRole="button"
                accessibilityLabel={`${i.name}, ${formatMoney(i.amount, currency)}, ${Math.round(share * 100)}%`}
                onPress={() => onSelect(i)}
                scaleTo={0.99}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
              >
                <MerchantAvatar
                  name={i.name}
                  category={i.categoryId ? { icon: icons?.[i.categoryId] ?? null, color: i.color } : null}
                  icon={i.categoryId ? undefined : "help"}
                  tint={i.categoryId ? undefined : { bg: c.surface2, fg: c.transfer }}
                />
                <View style={styles.middle}>
                  <Text testID="legend-name" numberOfLines={1} style={[type.body, { color: c.text, fontWeight: "500" }]}>
                    {i.name}
                  </Text>
                  <View style={[styles.shareTrack, { backgroundColor: c.surface2 }]}>
                    <View style={[styles.shareFill, { width: `${Math.max(2, share * 100)}%`, backgroundColor: colorOf(i) }]} />
                  </View>
                </View>
                <View style={styles.right}>
                  <Text style={[type.callout, styles.tab, { color: c.text, fontWeight: "600" }]}>{formatMoney(i.amount, currency)}</Text>
                  <Text style={[type.caption, styles.tab, { color: c.muted }]}>{Math.round(share * 100)}%</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={c.muted} />
              </PressableScale>
            </FadeIn>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", height: 14, width: "100%", transformOrigin: "left" },
  segment: { height: "100%", minWidth: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 8 },
  middle: { flex: 1, minWidth: 0, gap: 6 },
  shareTrack: { height: 4, borderRadius: radius.pill, overflow: "hidden", width: "100%" },
  shareFill: { height: "100%", borderRadius: radius.pill },
  right: { alignItems: "flex-end", flexShrink: 0 },
  tab: { fontVariant: ["tabular-nums"] },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: 52 },
});
