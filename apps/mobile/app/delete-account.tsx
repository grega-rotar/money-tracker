import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Body, Button, ErrorText, Heading, Screen, TextField } from "../components/ui";
import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";

export const DELETE_WARNING = "This permanently deletes all your accounts, transactions and bank connections.";

export default function DeleteAccountScreen() {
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
    <Screen>
      <Heading>Delete account</Heading>
      <Body>{DELETE_WARNING}</Body>
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={confirm} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title="Delete my account" variant="danger" onPress={confirm} loading={loading} />
      <Button title="Cancel" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
