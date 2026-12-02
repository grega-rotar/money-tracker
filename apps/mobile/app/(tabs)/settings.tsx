import Ionicons from "@expo/vector-icons/Ionicons";
import { COMMON_CURRENCIES } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Chips } from "../../components/Chips";
import { MerchantAvatar } from "../../components/MerchantAvatar";
import { FadeIn, PressableScale } from "../../components/motion";
import { useToast } from "../../components/Toast";
import { AiMark } from "../../components/brand/AiMark";
import { Card, Heading, ListGroup, Screen, SectionLabel, type IconOrArt } from "../../components/ui";
import { api } from "../../lib/api";
import { authClient } from "../../lib/auth-client";
import { useAiStatus } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";

export function SettingRow({
  icon,
  art,
  label,
  value,
  onPress,
  tone = "default",
}: IconOrArt & {
  label: string;
  value?: string;
  onPress: () => void;
  tone?: "default" | "danger" | "ai";
}) {
  const c = useColors();
  const ink = tone === "danger" ? c.danger : tone === "ai" ? c.ai : c.text;
  const tile = tone === "danger" ? c.dangerSoft : tone === "ai" ? c.aiSoft : c.surface2;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      scaleTo={0.99}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
    >
      <View style={[styles.iconTile, { backgroundColor: tile }]}>
        {art ?? <Ionicons name={icon!} size={18} color={ink} />}
      </View>
      <Text style={[type.body, { color: tone === "danger" ? c.danger : c.text, flex: 1, fontWeight: "500" }]}>{label}</Text>
      {value ? <Text style={[type.callout, { color: c.muted }]}>{value}</Text> : null}
      {tone === "danger" ? null : <Ionicons name="chevron-forward" size={16} color={c.muted} />}
    </PressableScale>
  );
}

export default function SettingsScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const toast = useToast();
  const ai = useAiStatus();
  const [picking, setPicking] = useState(false);
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ email: string; baseCurrency: string }>("/me"),
    enabled: Boolean(session),
  });
  const setBase = useMutation({
    mutationFn: (baseCurrency: string) => api("/me", { method: "PATCH", body: { baseCurrency } }),
    onSuccess: async () => {
      // Every total and converted amount depends on the base currency.
      await queryClient.invalidateQueries();
      toast("Base currency updated");
    },
  });

  async function logOut() {
    await authClient.signOut();
    // Switch to Log in (unmounting signed-in screens) before dropping cached data, so
    // nothing refetches without a session.
    await authClient.getSession();
    queryClient.clear();
  }

  const email = session?.user.email;
  const ROW_INSET = 60;

  return (
    <Screen>
      <Heading>Settings</Heading>
      {email ? (
        <FadeIn>
          <Card style={styles.profile}>
            <MerchantAvatar name={email.split("@")[0]!.replace(/[._-]/g, " ")} size={48} />
            <Text style={[type.body, { color: c.muted, flex: 1 }]} numberOfLines={2}>
              Signed in as {email}
            </Text>
          </Card>
        </FadeIn>
      ) : null}

      <SectionLabel>Money</SectionLabel>
      <ListGroup inset={ROW_INSET}>
        {me.data ? (
          <SettingRow icon="cash-outline" label="Base currency" value={me.data.baseCurrency} onPress={() => setPicking(true)} />
        ) : null}
        <SettingRow icon="grid-outline" label="Categories" onPress={() => router.push("/categories")} />
        <SettingRow icon="repeat" label="Recurring payments" onPress={() => router.push("/recurring")} />
      </ListGroup>

      <SectionLabel>Import and banks</SectionLabel>
      <ListGroup inset={ROW_INSET}>
        {ai.available ? <SettingRow art={<AiMark size={20} decorative />} tone="ai" label="Smart import" onPress={() => router.push("/smart-import")} /> : null}
        <SettingRow icon="document-text-outline" label="Import Revolut CSV" onPress={() => router.push("/import")} />
        <SettingRow icon="business-outline" label="Banks" onPress={() => router.push("/settings/banks")} />
      </ListGroup>

      {Platform.OS === "web" ? (
        <>
          <SectionLabel>Your data</SectionLabel>
          <ListGroup inset={ROW_INSET}>
            <SettingRow icon="download-outline" label="Export CSV" onPress={() => window.location.assign("/api/export.csv")} />
          </ListGroup>
        </>
      ) : null}

      <SectionLabel>Account</SectionLabel>
      <ListGroup inset={ROW_INSET}>
        <SettingRow icon="log-out-outline" label="Log out" onPress={logOut} />
        <SettingRow icon="trash-outline" tone="danger" label="Delete account" onPress={() => router.push("/delete-account")} />
      </ListGroup>

      <BottomSheet visible={picking} onClose={() => setPicking(false)} title="Base currency">
        <Text style={[type.body, { color: c.muted }]}>Totals, budgets and charts use this currency.</Text>
        {me.data ? (
          <Chips
            label="Base currency"
            options={COMMON_CURRENCIES.map((cur) => ({ value: cur, label: cur }))}
            value={me.data.baseCurrency}
            onChange={(cur) => {
              setPicking(false);
              if (cur !== me.data.baseCurrency) setBase.mutate(cur);
            }}
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16 },
  iconTile: { width: 32, height: 32, borderRadius: radius.sm + 2, alignItems: "center", justifyContent: "center" },
  profile: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
});
