import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Body, Button, ErrorText, MODAL_SAFE_TOP, Screen, SheetHeader } from "../components/ui";
import { PasswordField } from "../components/AuthScreen";
import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";
import { useColors } from "../lib/theme";
import { radius } from "../lib/tokens";

export const DELETE_WARNING = "This permanently deletes all your accounts, transactions and bank connections.";

export default function DeleteAccountScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function confirm() {
    setError(null);
    if (!password) return setError("Enter your password");
    setLoading(true);
    const { error: e } = await authClient.deleteUser({ password });
    setLoading(false);
    if (e) {
      setError(e.code === "INVALID_PASSWORD" ? "Wrong password" : authErrorMessage(e));
      return;
    }
    // The session is gone: refreshing it switches the root layout to Log in, which
    // unmounts the signed-in screens before their cached data is dropped.
    await authClient.getSession();
    queryClient.clear();
  }

  return (
    <Screen
      safeTop={MODAL_SAFE_TOP}
      header={<SheetHeader title="Delete account" onClose={() => router.back()} />}
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button title="Delete my account" variant="dangerSolid" onPress={confirm} loading={loading} />
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
        </>
      }
    >
      <View style={[styles.warning, { backgroundColor: c.dangerSoft }]}>
        <Ionicons name="warning" size={22} color={c.danger} />
        <View style={{ flex: 1 }}>
          <Body>{DELETE_WARNING}</Body>
        </View>
      </View>
      <PasswordField label="Password" value={password} onChangeText={setPassword} autoComplete="current-password" onSubmitEditing={confirm} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  warning: { flexDirection: "row", gap: 12, padding: 16, borderRadius: radius.lg, alignItems: "flex-start" },
});
