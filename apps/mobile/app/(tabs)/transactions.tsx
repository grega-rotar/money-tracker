import { addMonths, formatDayHeader, formatMonth, isValidMonth, monthOf } from "@money/core";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { TransactionRow } from "../../components/TransactionRow";
import { Screen } from "../../components/ui";
import { api } from "../../lib/api";
import { useColors } from "../../lib/theme";
import type { Transaction } from "../../lib/types";

function groupByDate(items: Transaction[]): { date: string; items: Transaction[] }[] {
  const groups: { date: string; items: Transaction[] }[] = [];
  for (const t of items) {
    const last = groups.at(-1);
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return groups;
}

export default function TransactionsScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isValidMonth(params.month) ? params.month : monthOf();
  const query = useQuery({
    queryKey: ["transactions", { month }],
    queryFn: () => api<{ items: Transaction[]; nextCursor: string | null }>(`/transactions?month=${month}`),
  });
  const add = () => router.push({ pathname: "/transaction/new", params: { month } });
  const setMonth = (m: string) => router.setParams({ month: m });

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonth(addMonths(month, -1))} hitSlop={10}>
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {formatMonth(month)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(addMonths(month, 1))} hitSlop={10}>
          <Ionicons name="chevron-forward" size={22} color={c.text} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add transaction"
          onPress={add}
          style={[styles.add, { backgroundColor: c.primary }]}
        >
          <Ionicons name="add" size={24} color={c.onPrimary} />
        </Pressable>
      </View>

      {query.isPending ? (
        <SkeletonRows />
      ) : query.isError ? (
        <InlineRetry what="transactions" onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
      ) : (
        groupByDate(query.data.items).map((g) => (
          <View key={g.date} testID="transaction-group" style={{ gap: 4 }}>
            <Text testID="group-header" style={[styles.groupHeader, { color: c.muted }]}>
              {formatDayHeader(g.date)}
            </Text>
            <View style={[styles.list, { borderColor: c.border }]}>
              {g.items.map((t) => (
                <TransactionRow key={t.id} tx={t} onPress={() => router.push(`/transaction/${t.id}`)} />
              ))}
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  title: { fontSize: 22, fontWeight: "700" },
  add: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  groupHeader: { fontSize: 13, fontWeight: "600", marginTop: 6 },
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
});
