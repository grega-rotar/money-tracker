import { formatMoney } from "@money/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import type { CategoryTotal } from "../lib/types";

/**
 * Spending by category as one stacked bar (2px gaps between segments) plus a legend in
 * the same order. Colour follows the category; Uncategorised is the neutral grey.
 */
export function CategoryChart({
  items,
  currency,
  onSelect,
}: {
  items: CategoryTotal[];
  currency: string;
  onSelect: (item: CategoryTotal) => void;
}) {
  const c = useColors();
  const total = items.reduce((s, i) => s + i.amount, 0) || 1;
  const colorOf = (i: CategoryTotal) => i.color ?? c.transfer;
  return (
    <View style={{ gap: 12 }}>
      <View accessibilityRole="image" accessibilityLabel="Spending by category" style={styles.bar}>
        {items.map((i, idx) => (
          <Pressable
            key={i.categoryId ?? "none"}
            testID="category-segment"
            accessibilityRole="button"
            accessibilityLabel={`${i.name} ${formatMoney(i.amount, currency)}`}
            onPress={() => onSelect(i)}
            style={[
              styles.segment,
              {
                flexGrow: i.amount / total,
                backgroundColor: colorOf(i),
                marginLeft: idx === 0 ? 0 : 2,
                borderTopLeftRadius: idx === 0 ? 4 : 0,
                borderBottomLeftRadius: idx === 0 ? 4 : 0,
                borderTopRightRadius: idx === items.length - 1 ? 4 : 0,
                borderBottomRightRadius: idx === items.length - 1 ? 4 : 0,
              },
            ]}
          />
        ))}
      </View>
      <View style={{ gap: 2 }}>
        {items.map((i) => (
          <Pressable
            key={i.categoryId ?? "none"}
            testID="category-legend-item"
            accessibilityRole="button"
            onPress={() => onSelect(i)}
            style={styles.legendRow}
          >
            <View style={[styles.swatch, { backgroundColor: colorOf(i) }]} />
            <Text testID="legend-name" style={[styles.legendName, { color: c.text }]}>
              {i.name}
            </Text>
            <Text style={[styles.legendValue, { color: c.text }]}>{formatMoney(i.amount, currency)}</Text>
            <Text style={[styles.legendShare, { color: c.muted }]}>{Math.round((i.amount / total) * 100)}%</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", height: 18, width: "100%" },
  segment: { height: "100%", minWidth: 3 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendName: { flex: 1, fontSize: 15 },
  legendValue: { fontSize: 15, fontVariant: ["tabular-nums"] },
  legendShare: { width: 44, textAlign: "right", fontSize: 13, fontVariant: ["tabular-nums"] },
});
