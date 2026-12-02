import Ionicons from "@expo/vector-icons/Ionicons";
import { addMonths, formatMoney, formatMonth, formatSignedMoney, isValidMonth, monthOf } from "@money/core";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CategoryChart } from "../../components/CategoryChart";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { TrendChart } from "../../components/TrendChart";
import { Body, Screen } from "../../components/ui";
import { api } from "../../lib/api";
import { useBankConnections } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import type { Summary } from "../../lib/types";

export default function HomeScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isValidMonth(params.month) ? params.month : monthOf();
  const summary = useQuery({
    queryKey: ["summary", { month }],
    queryFn: () => api<Summary>(`/summary?month=${month}`),
  });
  const banks = useBankConnections();
  const expired = banks.data?.find((b) => b.status === "expired");
  const setMonth = (m: string) => router.setParams({ month: m });
  const add = () => router.push({ pathname: "/transaction/new", params: { month } });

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
      </View>

      {expired ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push("/settings/banks")}
          style={[styles.banner, { backgroundColor: c.surface, borderColor: c.danger }]}
        >
          <Text style={{ color: c.danger, fontSize: 15, fontWeight: "600" }}>
            {`${expired.institutionName} connection expired — Reconnect`}
          </Text>
        </Pressable>
      ) : null}
      {summary.isPending ? (
        <SkeletonRows count={3} />
      ) : summary.isError ? (
        <InlineRetry what="the summary" onRetry={() => summary.refetch()} />
      ) : !summary.data.hasTransactions ? (
        <EmptyState message="No transactions yet" action="Add transaction" onAction={add} />
      ) : summary.data.income === 0 && summary.data.spent === 0 ? (
        <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
      ) : (
        <>
          <View style={styles.totals}>
            <Text style={[styles.spent, { color: c.text }]}>{`Spent ${formatMoney(summary.data.spent, summary.data.currency)}`}</Text>
            <View style={styles.row}>
              <Text style={[styles.secondary, { color: c.income }]}>{`Income ${formatMoney(summary.data.income, summary.data.currency)}`}</Text>
              <Text style={[styles.secondary, { color: c.text }]}>{`Net ${formatSignedMoney(summary.data.net, summary.data.currency)}`}</Text>
            </View>
          </View>
          {summary.data.byCategory.length ? (
            <View style={[styles.card, { borderColor: c.border }]}>
              <Body muted>Spending by category</Body>
              <CategoryChart
                items={summary.data.byCategory}
                currency={summary.data.currency}
                onSelect={(item) =>
                  router.push({
                    pathname: "/transactions",
                    params: item.categoryId ? { month, category: item.categoryId } : { month },
                  })
                }
              />
            </View>
          ) : null}
          <View style={[styles.card, { borderColor: c.border }]}>
            <Body muted>Last 6 months</Body>
            <TrendChart trend={summary.data.trend} currency={summary.data.currency} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 24, fontWeight: "700" },
  totals: { gap: 4 },
  spent: { fontSize: 28, fontWeight: "700", fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  secondary: { fontSize: 16, fontVariant: ["tabular-nums"] },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  banner: { borderWidth: 1, borderRadius: 10, padding: 12 },
});
