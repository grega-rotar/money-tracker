import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Clink } from "../components/brand/Clink";
import { Confetti } from "../components/brand/Confetti";
import { FadeIn } from "../components/motion";
import { AccountPills } from "../components/Pill";
import { InlineRetry, SkeletonRows } from "../components/States";
import { Body, Button, Card, ErrorText, LinkText, MODAL_SAFE_TOP, Screen, SheetHeader } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { haptics } from "../lib/motion";
import { handOffToSmartImport } from "../lib/smart-import";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useAiStatus } from "../lib/queries";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";

interface ImportResult {
  imported: number;
  duplicates: number;
  skipped: number;
}

export default function ImportScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const accounts = useAccounts();
  const ai = useAiStatus();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  // Bumped on every import that added rows, so each one gets its own burst.
  const [burst, setBurst] = useState(0);

  const upload = useMutation({
    mutationFn: async (asset: DocumentPicker.DocumentPickerAsset) => {
      const form = new FormData();
      form.append("accountId", accountId!);
      if (Platform.OS === "web" && asset.file) form.append("file", asset.file, asset.name);
      else form.append("file", { uri: asset.uri, name: asset.name, type: asset.mimeType ?? "text/csv" } as unknown as Blob);
      return api<ImportResult>("/imports/revolut-csv", { method: "POST", form });
    },
    onSuccess: async (r) => {
      setResult(r);
      // FR-10: importing at least one row is a celebration (cheer, confetti, success haptic).
      if (r.imported > 0) {
        haptics.success();
        setBurst((n) => n + 1);
      }
      await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: (e, asset) => {
      // Not Revolut's account-statement CSV (other columns): Smart import reads any CSV.
      if (e instanceof ApiError && e.status === 422 && e.message.startsWith("Missing column")) {
        if (ai.available) {
          handOffToSmartImport(
            { name: asset.name, size: asset.size, mimeType: asset.mimeType, uri: asset.uri, file: Platform.OS === "web" ? asset.file : undefined },
            accountId,
          );
          router.replace("/smart-import");
          return;
        }
        return setError("This isn't a Revolut account statement CSV. Export it from Revolut app → Account → Statement → Excel/CSV.");
      }
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    },
  });

  async function choose() {
    setError(null);
    setResult(null);
    if (!accountId) return setError("Pick the account the statement belongs to");
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "application/vnd.ms-excel", "*/*"],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    upload.mutate(picked.assets[0]);
  }

  return (
    <Screen
      safeTop={MODAL_SAFE_TOP}
      header={<SheetHeader title="Import Revolut CSV" onClose={() => router.back()} />}
      overlay={result && result.imported > 0 ? <Confetti key={burst} /> : null}
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button title="Choose CSV file" icon="document-attach-outline" onPress={choose} loading={upload.isPending} />
        </>
      }
    >
      <View style={[styles.hint, { backgroundColor: c.surface2 }]}>
        <Ionicons name="information-circle-outline" size={20} color={c.muted} />
        <View style={{ flex: 1 }}>
          <Body muted>Revolut app → Account → Statement → Excel/CSV</Body>
        </View>
      </View>
      {accounts.isPending ? (
        <SkeletonRows count={2} />
      ) : accounts.isError ? (
        <InlineRetry what="accounts" onRetry={() => accounts.refetch()} />
      ) : (
        <AccountPills
          accounts={accounts.data}
          value={accountId}
          onChange={(v) => {
            setAccountId(v);
            setResult(null);
          }}
        />
      )}
      {result ? (
        <FadeIn>
          <Card testID="import-result" style={styles.result}>
            <Clink mood={result.imported > 0 ? "cheer" : "idle"} size={96} />
            <Text style={[type.headline, { color: c.text, textAlign: "center" }]}>
              {`${result.imported} imported · ${result.duplicates} duplicates · ${result.skipped} skipped (pending or reverted)`}
            </Text>
          </Card>
        </FadeIn>
      ) : null}
      {ai.available ? (
        <LinkText align="center" onPress={() => router.push("/smart-import")}>
          Try Smart import for other banks, PDFs or photos
        </LinkText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: radius.lg },
  result: { alignItems: "center", gap: 12 },
});
