import { formatDayHeader, formatMoney } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState, InlineRetry, SkeletonRows } from "../components/States";
import { useToast } from "../components/Toast";
import { Body, Heading, LinkText, Screen } from "../components/ui";
import { api } from "../lib/api";
import { useColors } from "../lib/theme";

interface RecurringItem {
  id: string;
  name: string;
  amount: number;
  currency: string;
  nextExpected: string;
}

export default function RecurringScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const toast = useToast();
  const recurring = useQuery({
    queryKey: ["recurring"],
    queryFn: () => api<{ items: RecurringItem[]; monthlyTotal: number; currency: string }>("/recurring"),
  });
  const ignore = useMutation({
    mutationFn: (id: string) => api(`/recurring/${id}`, { method: "PATCH", body: { ignored: true } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["recurring"] });
      toast("Ignored");
    },
  });

  return (
    <Screen>
      <Heading>Recurring payments</Heading>
      {recurring.isPending ? (
        <SkeletonRows count={3} />
      ) : recurring.isError ? (
        <InlineRetry what="recurring payments" onRetry={() => recurring.refetch()} />
      ) : recurring.data.items.length === 0 ? (
        <EmptyState message="No recurring payments found yet" />
      ) : (
        <>
          <View style={[styles.list, { borderColor: c.border }]}>
            {recurring.data.items.map((r) => (
              <View key={r.id} testID="recurring-row" style={[styles.row, { borderColor: c.border }]}>
                <Text style={[styles.text, { color: c.text }]}>
                  {`${r.name} ${formatMoney(r.amount, r.currency)} · next ${formatDayHeader(r.nextExpected)}`}
                </Text>
                <LinkText onPress={() => ignore.mutate(r.id)}>Ignore</LinkText>
              </View>
            ))}
          </View>
          <Body>{`${formatMoney(recurring.data.monthlyTotal, recurring.data.currency)} per month`}</Body>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: { fontSize: 16, flexShrink: 1 },
});
