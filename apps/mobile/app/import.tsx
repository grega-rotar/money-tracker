import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Chips } from "../components/Chips";
import { InlineRetry, SkeletonRows } from "../components/States";
import { Body, Button, ErrorText, Heading, Screen } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts } from "../lib/queries";
import { useColors } from "../lib/theme";

interface ImportResult {
  imported: number;
  duplicates: number;
  skipped: number;
}

export default function ImportScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const accounts = useAccounts();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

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
      await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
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
    <Screen>
      <Heading>Import Revolut CSV</Heading>
      <Body muted>Revolut app → Account → Statement → Excel/CSV</Body>
      {accounts.isPending ? (
        <SkeletonRows count={2} />
      ) : accounts.isError ? (
        <InlineRetry what="accounts" onRetry={() => accounts.refetch()} />
      ) : (
        <Chips
          label="Account"
          options={accounts.data.map((a) => ({ value: a.id, label: a.name }))}
          value={accountId}
          onChange={(v) => {
            setAccountId(v);
            setResult(null);
          }}
        />
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title="Choose CSV file" onPress={choose} loading={upload.isPending} />
      {result ? (
        <View testID="import-result" style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
          <Text style={{ color: c.text, fontSize: 16, fontWeight: "600" }}>
            {`${result.imported} imported · ${result.duplicates} duplicates · ${result.skipped} skipped (pending or reverted)`}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 16 },
});
