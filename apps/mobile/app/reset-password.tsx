import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AuthScreen, PasswordField } from "../components/AuthScreen";
import { Clink } from "../components/brand/Clink";
import { Body, Button, ErrorText, Heading, LinkText } from "../components/ui";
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
      <AuthScreen top={<Clink mood="cheer" size={120} />}>
        <Heading>Password changed</Heading>
        <Body>You can now log in with your new password.</Body>
        <LinkText align="center" onPress={() => router.replace("/login")}>Go to Log in</LinkText>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <Heading>Choose a new password</Heading>
      <PasswordField label="New password" value={password} onChangeText={setPassword} autoComplete="new-password" />
      <PasswordField
        label="Confirm password"
        value={confirm}
        onChangeText={setConfirm}
        autoComplete="new-password"
        error={mismatch ? "Passwords don't match" : null}
        onSubmitEditing={submit}
      />
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button title="Change password" onPress={submit} loading={loading} />
    </AuthScreen>
  );
}
