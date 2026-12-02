import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { AnimatedAmount } from "../../components/AnimatedAmount";
import { BalanceHeader } from "../../components/BalanceHeader";
import { MerchantAvatar } from "../../components/MerchantAvatar";
import { FadeIn, PressableScale } from "../../components/motion";
import { EmptyState, InlineRetry, SkeletonBlock, SkeletonRows } from "../../components/States";
import { Button, Heading, ListGroup, Screen } from "../../components/ui";
import { useAccounts, useAiStatus } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";

export default function AccountsScreen() {
  const c = useColors();
  const accounts = useAccounts();
  const ai = useAiStatus();
  const add = () => router.push("/add-account");
  const list = accounts.data ?? [];
  // Only total when every account shares a currency: the UI never does FX itself.
  const oneCurrency = list.length > 0 && list.every((a) => a.currency === list[0]!.currency);

  return (
    <Screen>
      <Heading>Accounts</Heading>
      {accounts.isPending ? (
        <View style={{ gap: 16 }}>
          <SkeletonBlock height={90} />
          <SkeletonRows count={3} />
        </View>
      ) : accounts.isError ? (
        <InlineRetry what="accounts" onRetry={() => accounts.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="wallet-outline" message="No accounts yet" hint="Add your bank account or a cash wallet." action="Add account" onAction={add} />
      ) : (
        <>
          {oneCurrency ? (
            <FadeIn>
              <BalanceHeader overline="Total" value={list.reduce((s, a) => s + a.balance, 0)} currency={list[0]!.currency} />
            </FadeIn>
          ) : null}
          <ListGroup>
            {list.map((a, i) => (
              <FadeIn key={a.id} index={i}>
                <PressableScale
                  testID="account-row"
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/transactions", params: { account: a.id } })}
                  scaleTo={0.99}
                  style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
                >
                  <MerchantAvatar name={a.name} icon={a.bankConnectionId ? "business" : "wallet"} />
                  <View style={styles.middle}>
                    <Text testID="account-name" numberOfLines={1} style={[type.body, { color: c.text, fontWeight: "500" }]}>
                      {a.name}
                    </Text>
                    <Text style={[type.caption, { color: c.muted }]}>{`${a.currency} · ${a.bankConnectionId ? "Bank" : "Manual"}`}</Text>
                  </View>
                  <AnimatedAmount value={a.balance} currency={a.currency} style={[type.callout, { color: c.text, fontWeight: "600" }]} />
                  <Ionicons name="chevron-forward" size={16} color={c.muted} />
                </PressableScale>
              </FadeIn>
            ))}
          </ListGroup>
          <Button title="Add account" icon="add" onPress={add} />
          {ai.available ? (
            <Button title="Upload a statement" icon="cloud-upload-outline" variant="secondary" onPress={() => router.push("/smart-import")} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12 },
  middle: { flex: 1, minWidth: 0, gap: 2 },
});
