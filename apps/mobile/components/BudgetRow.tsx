import { formatMoney } from "@money/core";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import type { BudgetLine } from "../lib/types";
import { MerchantAvatar } from "./MerchantAvatar";
import { PressableScale } from "./motion";
import { ProgressBar } from "./ProgressBar";

export function BudgetRow({
  line,
  currency,
  icon,
  index = 0,
  onPress,
}: {
  line: BudgetLine;
  currency: string;
  /** The category's icon name, when the screen has it. */
  icon?: string | null;
  index?: number;
  onPress?: () => void;
}) {
  const c = useColors();
  const statusColor = line.status === "over" ? c.danger : line.status === "warning" ? c.warning : c.muted;
  const right =
    line.status === "over"
      ? `${formatMoney(-line.remaining, currency)} over`
      : `${formatMoney(line.remaining, currency)} left`;
  const body = (
    <>
      <View style={styles.top}>
        <MerchantAvatar name={line.name} category={{ icon: icon ?? null, color: line.color }} size={36} />
        <Text numberOfLines={1} style={[type.body, styles.name, { color: c.text }]}>
          {line.name}
        </Text>
        <Text style={[type.callout, styles.right, { color: statusColor }]}>{right}</Text>
      </View>
      <View style={styles.bottom}>
        <ProgressBar
          percent={line.percent}
          status={line.status}
          label={`${line.name} ${line.percent}%`}
          index={index}
          fillTestID="budget-bar-fill"
        />
        <Text style={[type.caption, styles.tab, { color: c.muted }]}>
          {`${formatMoney(line.spent, currency)} of ${formatMoney(line.budget, currency)}`}
        </Text>
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View testID="budget-row" style={styles.row}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale
      testID="budget-row"
      accessibilityRole="button"
      accessibilityLabel={`${line.name}, ${right}. Edit budget`}
      onPress={onPress}
      scaleTo={0.99}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
    >
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontWeight: "500", flex: 1, minWidth: 0 },
  right: { fontWeight: "600", fontVariant: ["tabular-nums"], flexShrink: 0 },
  bottom: { gap: 6, paddingLeft: 48 },
  tab: { fontVariant: ["tabular-nums"] },
});
