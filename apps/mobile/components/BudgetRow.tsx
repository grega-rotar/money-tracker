import { budgetHealth, formatMoney } from "@money/core";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import type { BudgetLine } from "../lib/types";
import { Badge, type BadgeTone } from "./Badge";
import { MerchantAvatar } from "./MerchantAvatar";
import { PressableScale } from "./motion";
import { ProgressBar } from "./ProgressBar";

export function BudgetRow({
  line,
  currency,
  icon,
  index = 0,
  onPress,
  pace = FULL_MONTH,
  paceTick = false,
}: {
  line: BudgetLine;
  currency: string;
  /** The category's icon name, when the screen has it. */
  icon?: string | null;
  index?: number;
  onPress?: () => void;
  /** Day of the month reached (past months: the whole month), for the health badge. */
  pace?: { day: number; daysInMonth: number };
  /** Draw the pace tick on the bar (the current month only). */
  paceTick?: boolean;
}) {
  const c = useColors();
  const health = HEALTH[budgetHealth({ spent: line.spent, budget: line.budget, ...pace })];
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
          pace={paceTick ? (pace.day * 100) / pace.daysInMonth : undefined}
        />
        <View style={styles.meta}>
          <Text style={[type.caption, styles.tab, { color: c.muted }]}>
            {`${formatMoney(line.spent, currency)} of ${formatMoney(line.budget, currency)}`}
          </Text>
          <Badge testID="budget-health" label={health.word} tone={health.tone} />
        </View>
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
      accessibilityLabel={`${line.name}, ${right}, ${health.word}. Edit budget`}
      onPress={onPress}
      scaleTo={0.99}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
    >
      {body}
    </PressableScale>
  );
}

const FULL_MONTH = { day: 1, daysInMonth: 1 };

/** The §8.6 health mapping: word and Badge tone. */
const HEALTH: Record<ReturnType<typeof budgetHealth>, { word: string; tone: BadgeTone }> = {
  "on-track": { word: "On track", tone: "income" },
  watch: { word: "Watch", tone: "warning" },
  over: { word: "Over", tone: "danger" },
};

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontWeight: "500", flex: 1, minWidth: 0 },
  right: { fontWeight: "600", fontVariant: ["tabular-nums"], flexShrink: 0 },
  bottom: { gap: 6, paddingLeft: 48 },
  tab: { fontVariant: ["tabular-nums"], flexShrink: 1 },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
