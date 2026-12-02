import { formatMoney } from "@money/core";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";

const HEIGHT = 140;

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, 1)));
}

/** M8: grows from the bottom on first show, tweens between values afterwards. */
function Bar({ value, color, delay }: { value: number; color: string; delay: number }) {
  const motion = useMotionEnabled();
  const h = useSharedValue(motion ? 0 : value);
  const first = useSharedValue(1);
  useEffect(() => {
    if (!motion) {
      h.value = value;
      return;
    }
    const isFirst = first.value === 1;
    first.value = 0;
    h.value = isFirst
      ? withDelay(delay, withTiming(value, { duration: 400, easing: easings.out }))
      : withTiming(value, { duration: 300, easing: easings.inOut });
  }, [value, motion, delay, h, first]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, motion ? style : { height: value }]} />;
}

/** Income and spending per month as paired bars on one shared scale. */
export function TrendChart({
  trend,
  currency,
  selected,
  onSelectMonth,
}: {
  trend: { month: string; income: number; spent: number }[];
  currency: string;
  selected?: string;
  onSelectMonth?: (month: string) => void;
}) {
  const c = useColors();
  const max = Math.max(1, ...trend.flatMap((t) => [t.income, t.spent]));
  const px = (v: number) => (v ? Math.max(3, (v / max) * HEIGHT) : 0);
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.legend}>
        <View style={[styles.key, { backgroundColor: c.surface2 }]}>
          <View style={[styles.swatch, { backgroundColor: c.income }]} />
          <Text style={[type.caption, { color: c.text }]}>Income</Text>
        </View>
        <View style={[styles.key, { backgroundColor: c.surface2 }]}>
          <View style={[styles.swatch, { backgroundColor: c.primary }]} />
          <Text style={[type.caption, { color: c.text }]}>Spent</Text>
        </View>
      </View>
      <View style={styles.plot}>
        <View style={[styles.grid, { top: 0, backgroundColor: c.outline }]} />
        <View style={[styles.grid, { top: HEIGHT / 2, backgroundColor: c.outline }]} />
        {trend.map((t, i) => {
          const active = !selected || t.month === selected;
          return (
            <Pressable
              key={t.month}
              testID="trend-month"
              accessible
              accessibilityRole={onSelectMonth ? "button" : undefined}
              accessibilityLabel={`${monthLabel(t.month)}: income ${formatMoney(t.income, currency)}, spent ${formatMoney(t.spent, currency)}`}
              disabled={!onSelectMonth}
              onPress={() => onSelectMonth?.(t.month)}
              style={[styles.group, { opacity: active ? 1 : 0.45 }]}
            >
              <Bar value={px(t.income)} color={c.income} delay={i * 30} />
              <Bar value={px(t.spent)} color={c.primary} delay={i * 30} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels}>
        {trend.map((t) => {
          const active = t.month === selected;
          return (
            <Text key={t.month} style={[type.caption, styles.label, { color: active ? c.text : c.muted, fontWeight: active ? "600" : "500" }]}>
              {monthLabel(t.month)}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: "row", gap: 8 },
  key: { flexDirection: "row", alignItems: "center", gap: 6, height: 24, paddingHorizontal: 8, borderRadius: radius.sm },
  swatch: { width: 8, height: 8, borderRadius: 4 },
  plot: { flexDirection: "row", alignItems: "flex-end", height: HEIGHT, gap: 8 },
  grid: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth },
  group: { flex: 1, height: "100%", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 3 },
  bar: { width: 10, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: "row", gap: 8 },
  label: { flex: 1, textAlign: "center" },
});
