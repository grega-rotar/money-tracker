import { formatDayHeader, formatMoney } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { MerchantAvatar } from "../components/MerchantAvatar";
import { FadeIn } from "../components/motion";
import { EmptyState, InlineRetry, SkeletonRows } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, Heading, ListGroup, Screen } from "../components/ui";
import { api } from "../lib/api";
import { useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";

interface RecurringItem {
  id: string;
  name: string;
  amount: number;
  currency: string;
  nextExpected: string;
}

export default function RecurringScreen() {
  const c = useColors();
  const motion = useMotionEnabled();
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
    <Screen safeTop={false}>
      <Heading>Recurring payments</Heading>
      {recurring.isPending ? (
        <SkeletonRows count={3} />
      ) : recurring.isError ? (
        <InlineRetry what="recurring payments" onRetry={() => recurring.refetch()} />
      ) : recurring.data.items.length === 0 ? (
        <EmptyState icon="repeat" message="No recurring payments found yet" hint="Payments that repeat each month show up here." />
      ) : (
        <>
          <FadeIn style={styles.hero}>
            <Text style={[type.overline, { color: c.muted }]}>Subscriptions and bills</Text>
            <Text style={[type.displaySm, { color: c.text }]}>
              {formatMoney(recurring.data.monthlyTotal, recurring.data.currency)}
              <Text style={[type.headline, { color: c.muted }]}> per month</Text>
            </Text>
          </FadeIn>
          <ListGroup>
            {recurring.data.items.map((r, i) => (
              <Animated.View
                key={r.id}
                layout={motion ? LinearTransition.duration(200) : undefined}
                exiting={motion ? FadeOut.duration(200) : undefined}
              >
                <FadeIn index={i}>
                  <View testID="recurring-row" style={styles.row}>
                    <MerchantAvatar name={r.name} />
                    <Text style={[type.body, styles.text, { color: c.text }]}>
                      <Text style={{ fontWeight: "600" }}>{r.name}</Text>
                      <Text style={styles.tab}>{` ${formatMoney(r.amount, r.currency)}`}</Text>
                      <Text style={[type.caption, { color: c.muted }]}>{` · next ${formatDayHeader(r.nextExpected)}`}</Text>
                    </Text>
                    <Button title="Ignore" variant="ghost" size="sm" fullWidth={false} onPress={() => ignore.mutate(r.id)} />
                  </View>
                </FadeIn>
              </Animated.View>
            ))}
          </ListGroup>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 6, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingLeft: 16, paddingRight: 8, paddingVertical: 8 },
  text: { flex: 1, flexShrink: 1 },
  tab: { fontVariant: ["tabular-nums"] },
});
