import { formatMoney } from "@money/core";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import type { BudgetLine } from "../lib/types";

export function BudgetRow({ line, currency }: { line: BudgetLine; currency: string }) {
  const c = useColors();
  const statusColor = line.status === "over" ? c.danger : line.status === "warning" ? c.warning : c.primary;
  const right =
    line.status === "over"
      ? `${formatMoney(-line.remaining, currency)} over`
      : `${formatMoney(line.remaining, currency)} left`;
  return (
    <View testID="budget-row" style={[styles.row, { borderColor: c.border }]}>
      <View style={styles.top}>
        <Text style={[styles.name, { color: c.text }]}>{line.name}</Text>
        <Text style={[styles.right, { color: line.status === "ok" ? c.muted : statusColor }]}>{right}</Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`${line.name} ${line.percent}%`}
        accessibilityValue={{ min: 0, max: 100, now: Math.min(100, line.percent) }}
        style={[styles.track, { backgroundColor: c.surface }]}
      >
        <View testID="budget-bar-fill" style={[styles.fill, { width: `${Math.min(100, line.percent)}%`, backgroundColor: statusColor }]} />
      </View>
      <Text style={[styles.detail, { color: c.muted }]}>
        {`${formatMoney(line.spent, currency)} of ${formatMoney(line.budget, currency)}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 12, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  name: { fontSize: 16, fontWeight: "500" },
  right: { fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  detail: { fontSize: 13, fontVariant: ["tabular-nums"] },
});
