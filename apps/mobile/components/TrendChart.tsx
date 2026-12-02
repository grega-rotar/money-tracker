import { formatMoney } from "@money/core";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";

const INCOME = "#008a17";
const SPENT = "#257de0";
const HEIGHT = 120;

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, 1)));
}

/** Income and spending per month as paired bars on one shared axis. */
export function TrendChart({ trend, currency }: { trend: { month: string; income: number; spent: number }[]; currency: string }) {
  const c = useColors();
  const max = Math.max(1, ...trend.flatMap((t) => [t.income, t.spent]));
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: INCOME }]} />
        <Text style={{ color: c.text, fontSize: 13 }}>Income</Text>
        <View style={[styles.swatch, { backgroundColor: SPENT, marginLeft: 12 }]} />
        <Text style={{ color: c.text, fontSize: 13 }}>Spent</Text>
      </View>
      <View style={[styles.plot, { borderBottomColor: c.border }]}>
        {trend.map((t) => (
          <View
            key={t.month}
            testID="trend-month"
            accessible
            accessibilityLabel={`${monthLabel(t.month)}: income ${formatMoney(t.income, currency)}, spent ${formatMoney(t.spent, currency)}`}
            style={styles.group}
          >
            <View style={[styles.bar, { height: Math.max(t.income ? 2 : 0, (t.income / max) * HEIGHT), backgroundColor: INCOME }]} />
            <View style={[styles.bar, { height: Math.max(t.spent ? 2 : 0, (t.spent / max) * HEIGHT), backgroundColor: SPENT }]} />
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {trend.map((t) => (
          <Text key={t.month} style={[styles.label, { color: c.muted }]}>
            {monthLabel(t.month)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  plot: { flexDirection: "row", alignItems: "flex-end", height: HEIGHT, borderBottomWidth: 1, gap: 8 },
  group: { flex: 1, height: "100%", flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 2 },
  bar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: "row", gap: 8 },
  label: { flex: 1, textAlign: "center", fontSize: 12 },
});
