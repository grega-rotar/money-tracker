import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Body, Button, ErrorText, Heading, LinkText, Screen, TextField } from "../components/ui";
import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";

export default function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function submit() {
    setFormError(null);
    if (password !== confirm) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    if (!token) {
      setFormError("This reset link is invalid or has expired. Ask for a new one.");
      return;
    }
    setLoading(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);
    if (error) {
      setFormError(
        error.code === "INVALID_TOKEN"
          ? "This reset link is invalid or has expired. Ask for a new one."
          : authErrorMessage(error),
      );
      return;
    }
    // The server revoked every session; drop this device's too so Log in is reachable.
    await authClient.signOut().catch(() => {});
    setDone(true);
  }

  if (done) {
    return (
      <Screen>
        <Heading>Password changed</Heading>
        <Body>You can now log in with your new password.</Body>
        <LinkText onPress={() => router.replace("/login")}>Go to Log in</LinkText>
      </Screen>
    );
  }

  return (
    <Screen>
      <Heading>Choose a new password</Heading>
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      <TextField
        label="Confirm password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        autoComplete="new-password"
        error={mismatch ? "Passwords don't match" : null}
        onSubmitEditing={submit}
      />
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button title="Change password" onPress={submit} loading={loading} />
    </Screen>
  );
}
