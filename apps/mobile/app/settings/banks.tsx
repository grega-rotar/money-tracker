import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Badge } from "../../components/Badge";
import { MerchantAvatar } from "../../components/MerchantAvatar";
import { FadeIn } from "../../components/motion";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { Button, ErrorText, Heading, ListGroup, Screen } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useBankConnections } from "../../lib/queries";
import type { BankConnection } from "../../lib/types";
import { useColors } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";


const REVOLUT = "SI:Revolut";

function longDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(iso))
    .replace(/(\d+) (\w+) (\d+)/, (_, d, m, y) => `${d} ${m.slice(0, 3)} ${y}`);
}

export function badgeText(c: BankConnection): string {
  switch (c.status) {
    case "active":
      return c.validUntil ? `Active · renews by ${longDate(c.validUntil)}` : "Active";
    case "expired":
      return "Expired · Reconnect";
    case "failed":
      return "Failed · Try again";
    case "pending":
      return "Waiting for the bank";
    default:
      return "Disconnected";
  }
}


export default function BanksScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ connected?: string; error?: string }>();
  const connections = useBankConnections();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (params.connected === "1") toast("Bank connected");
  }, [params.connected, toast]);
  const returnError = params.error === "cancelled" ? "You cancelled at the bank. Nothing was connected." : params.error ? "The bank connection failed. Try again." : null;

  const connect = useMutation({
    mutationFn: () =>
      api<{ authUrl: string }>("/bank/connections", {
        method: "POST",
        body: { institutionId: REVOLUT, platform: Platform.OS === "web" ? "web" : "native" },
      }),
    onSuccess: async ({ authUrl }) => {
      if (Platform.OS === "web") {
        window.location.assign(authUrl);
        return;
      }
      await WebBrowser.openAuthSessionAsync(authUrl, "moneytracker://bank/connected");
      await queryClient.invalidateQueries({ queryKey: ["bank-connections"] });
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });
  const disconnect = useMutation({
    mutationFn: (id: string) => api(`/bank/connections/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["bank-connections"] });
      toast("Bank disconnected");
    },
  });

  const visible = connections.data?.filter((b) => b.status !== "revoked") ?? [];
  const tone = (b: BankConnection) => (b.status === "active" ? "income" : b.status === "pending" ? "neutral" : "danger");

  return (
    <Screen
      safeTop={false}
      footer={
        visible.length ? (
          <Button title="Connect Revolut" variant="secondary" icon="add" onPress={() => connect.mutate()} loading={connect.isPending} />
        ) : undefined
      }
    >
      <Heading>Banks</Heading>
      {returnError ? <ErrorCard text={returnError} /> : null}
      {error ? <ErrorCard text={error} /> : null}
      {connections.isPending ? (
        <SkeletonRows count={2} />
      ) : connections.isError ? (
        <InlineRetry what="bank connections" onRetry={() => connections.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="business-outline"
          message="No banks connected"
          hint="Connect your bank and new transactions arrive on their own."
          action="Connect a bank"
          onAction={() => connect.mutate()}
        />
      ) : (
        <ListGroup>
          {visible.map((b, i) => (
            <FadeIn key={b.id} index={i}>
              <View testID="bank-row" style={styles.row}>
                <MerchantAvatar name={b.institutionName} icon="business" />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[type.body, { color: c.text, fontWeight: "500" }]}>{b.institutionName}</Text>
                  <Badge testID="bank-badge" label={badgeText(b)} tone={tone(b)} />
                </View>
                {b.status === "expired" || b.status === "failed" ? (
                  <Button
                    title={b.status === "expired" ? "Reconnect" : "Try again"}
                    variant="ghost"
                    size="sm"
                    fullWidth={false}
                    onPress={() => connect.mutate()}
                  />
                ) : b.status === "active" ? (
                  <Button title="Disconnect" variant="ghost" size="sm" fullWidth={false} onPress={() => disconnect.mutate(b.id)} />
                ) : null}
              </View>
            </FadeIn>
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

function ErrorCard({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={[styles.error, { backgroundColor: c.dangerSoft }]}>
      <Ionicons name="alert-circle" size={20} color={c.danger} />
      <View style={{ flex: 1 }}>
        <ErrorText>{text}</ErrorText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingLeft: 16, paddingRight: 8, paddingVertical: 12 },
  error: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: radius.lg },
});
