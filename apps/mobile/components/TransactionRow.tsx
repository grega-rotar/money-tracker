import { formatSignedMoney } from "@money/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import type { Transaction } from "../lib/types";

export function TransactionRow({ tx, onPress }: { tx: Transaction; onPress?: () => void }) {
  const c = useColors();
  const label = tx.isTransfer ? "Transfer" : (tx.categoryName ?? "Uncategorised");
  const amountColor = tx.isTransfer ? c.transfer : tx.amount > 0 ? c.income : c.text;
  return (
    <Pressable testID="transaction-row" accessibilityRole="button" onPress={onPress} style={[styles.row, { borderColor: c.border }]}>
      <View style={styles.left}>
        <Text testID="transaction-description" numberOfLines={1} ellipsizeMode="tail" style={[styles.description, { color: c.text }]}>
          {tx.description}
        </Text>
        <View style={styles.labelRow}>
          {!tx.isTransfer && tx.categoryName === null ? (
            <View testID="uncategorised-dot" style={[styles.dot, { backgroundColor: c.transfer }]} />
          ) : null}
          <Text testID="transaction-label" style={[styles.label, { color: c.muted }]}>
            {label}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <Text testID="transaction-amount" numberOfLines={1} style={[styles.amount, { color: amountColor }]}>
          {formatSignedMoney(tx.amount, tx.currency)}
        </Text>
        {tx.baseAmount !== null && tx.baseAmount !== undefined && tx.baseCurrency ? (
          <Text testID="transaction-base-amount" numberOfLines={1} style={[styles.base, { color: c.muted }]}>
            ≈ {formatSignedMoney(tx.baseAmount, tx.baseCurrency)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  left: { flex: 1, minWidth: 0, gap: 2 },
  description: { fontSize: 16, fontWeight: "500" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 13 },
  right: { alignItems: "flex-end", flexShrink: 0 },
  amount: { fontSize: 16, fontVariant: ["tabular-nums"], flexShrink: 0 },
  base: { fontSize: 13, fontVariant: ["tabular-nums"] },
});
