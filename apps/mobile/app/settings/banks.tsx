import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { Button, ErrorText, Heading, LinkText, Screen } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useColors } from "../../lib/theme";

export interface BankConnection {
  id: string;
  institutionId: string;
  institutionName: string;
  status: "pending" | "active" | "expired" | "failed" | "revoked";
  validUntil: string | null;
  lastSyncedAt: string | null;
}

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

export function useBankConnections() {
  return useQuery({
    queryKey: ["bank-connections"],
    queryFn: () => api<{ items: BankConnection[] }>("/bank/connections").then((r) => r.items),
  });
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

  return (
    <Screen>
      <Heading>Banks</Heading>
      {returnError ? <ErrorText>{returnError}</ErrorText> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {connections.isPending ? (
        <SkeletonRows count={2} />
      ) : connections.isError ? (
        <InlineRetry what="bank connections" onRetry={() => connections.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState message="No banks connected" action="Connect a bank" onAction={() => connect.mutate()} />
      ) : (
        <>
          <View style={[styles.list, { borderColor: c.border }]}>
            {visible.map((b) => (
              <View key={b.id} testID="bank-row" style={[styles.row, { borderColor: c.border }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: "500" }}>{b.institutionName}</Text>
                  <Text
                    testID="bank-badge"
                    style={{ color: b.status === "active" ? c.income : b.status === "pending" ? c.muted : c.danger, fontSize: 14 }}
                  >
                    {badgeText(b)}
                  </Text>
                </View>
                {b.status === "expired" || b.status === "failed" ? (
                  <LinkText onPress={() => connect.mutate()}>{b.status === "expired" ? "Reconnect" : "Try again"}</LinkText>
                ) : b.status === "active" ? (
                  <LinkText onPress={() => disconnect.mutate(b.id)}>Disconnect</LinkText>
                ) : null}
              </View>
            ))}
          </View>
          <Button title="Connect Revolut" variant="secondary" onPress={() => connect.mutate()} loading={connect.isPending} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: StyleSheet.hairlineWidth },
});
