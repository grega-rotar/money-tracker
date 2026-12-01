import { formatMoney } from "@money/core";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { Button, Heading, Screen } from "../../components/ui";
import { api } from "../../lib/api";
import { useColors } from "../../lib/theme";
import type { Account } from "../../lib/types";

export function useAccounts() {
  return useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<{ items: Account[] }>("/accounts").then((r) => r.items),
  });
}

export default function AccountsScreen() {
  const c = useColors();
  const accounts = useAccounts();
  const add = () => router.push("/add-account");

  return (
    <Screen>
      <Heading>Accounts</Heading>
      {accounts.isPending ? (
        <SkeletonRows count={3} />
      ) : accounts.isError ? (
        <InlineRetry what="accounts" onRetry={() => accounts.refetch()} />
      ) : accounts.data.length === 0 ? (
        <EmptyState message="No accounts yet" action="Add account" onAction={add} />
      ) : (
        <>
          <View style={[styles.list, { borderColor: c.border }]}>
            {accounts.data.map((a) => (
              <View key={a.id} testID="account-row" style={[styles.row, { borderColor: c.border }]}>
                <Text testID="account-name" style={[styles.name, { color: c.text }]}>
                  {a.name}
                </Text>
                <Text style={[styles.amount, { color: c.text }]}>{formatMoney(a.balance, a.currency)}</Text>
              </View>
            ))}
          </View>
          <Button title="Add account" onPress={add} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  name: { fontSize: 16, fontWeight: "500", flexShrink: 1 },
  amount: { fontSize: 16, fontVariant: ["tabular-nums"] },
});
