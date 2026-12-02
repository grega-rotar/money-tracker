import { formatSignedMoney } from "@money/core";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import type { Transaction } from "../lib/types";
import { AmountText } from "./AmountText";
import { MerchantAvatar } from "./MerchantAvatar";
import { PressableScale } from "./motion";

export function TransactionRow({
  tx,
  onPress,
  onLongPress,
  onContextMenu,
  category,
}: {
  tx: Transaction;
  onPress?: () => void;
  /** Opens the row's actions (PRD playful redesign UI-009a). */
  onLongPress?: () => void;
  /** Web right-click: opens the same actions instead of the browser menu. */
  onContextMenu?: () => void;
  /** The row's category icon and colour, when the screen has them. */
  category?: { icon: string; color: string } | null;
}) {
  const c = useColors();
  const label = tx.isTransfer ? "Transfer" : (tx.categoryName ?? "Uncategorised");
  const uncategorised = !tx.isTransfer && tx.categoryName === null;
  return (
    <PressableScale
      testID="transaction-row"
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      {...(onContextMenu
        ? {
            onContextMenu: (e: { preventDefault?: () => void }) => {
              e.preventDefault?.();
              onContextMenu();
            },
          }
        : null)}
      scaleTo={0.99}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
    >
      <MerchantAvatar name={tx.description} isTransfer={tx.isTransfer} category={uncategorised ? null : (category ?? null)} />
      <View style={styles.left}>
        <Text testID="transaction-description" numberOfLines={1} ellipsizeMode="tail" style={[type.body, styles.description, { color: c.text }]}>
          {tx.description}
        </Text>
        <View style={styles.labelRow}>
          {uncategorised ? <View testID="uncategorised-dot" style={[styles.dot, { backgroundColor: c.transfer }]} /> : null}
          <Text testID="transaction-label" numberOfLines={1} style={[type.caption, { color: c.muted }]}>
            {label}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <AmountText testID="transaction-amount" amount={tx.amount} currency={tx.currency} isTransfer={tx.isTransfer} style={styles.amount} />
        {tx.baseAmount !== null && tx.baseAmount !== undefined && tx.baseCurrency ? (
          <Text testID="transaction-base-amount" numberOfLines={1} style={[type.caption, styles.tab, { color: c.muted }]}>
            ≈ {formatSignedMoney(tx.baseAmount, tx.baseCurrency)}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  left: { flex: 1, minWidth: 0, gap: 2 },
  description: { fontWeight: "500" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  right: { alignItems: "flex-end", flexShrink: 0, gap: 2 },
  amount: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  tab: { fontVariant: ["tabular-nums"] },
});
