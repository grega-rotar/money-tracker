import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AuthScreen, PasswordField } from "../components/AuthScreen";
import { Clink } from "../components/brand/Clink";
import { Body, Button, ErrorText, LinkText } from "../components/ui";
import { authClient } from "../lib/auth-client";
import { authErrorMessage } from "../lib/auth-errors";
import { haptics } from "../lib/motion";

export default function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [failures, setFailures] = useState(0);

  function fail() {
    setFailures((n) => n + 1);
    haptics.error();
  }

  async function submit() {
    setFormError(null);
    if (password !== confirm) {
      setMismatch(true);
      haptics.error();
      return;
    }
    setMismatch(false);
    if (!token) {
      setFormError("This reset link is invalid or has expired. Ask for a new one.");
      fail();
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
      fail();
      return;
    }
    // The server revoked every session; drop this device's too so Log in is reachable.
    await authClient.signOut().catch(() => {});
    setDone(true);
  }

  if (done) {
    return (
      <AuthScreen
        top={<Clink mood="cheer" size={120} />}
        title="Password changed"
        subtitle={<Body>You can now log in with your new password.</Body>}
        links={<LinkText align="center" onPress={() => router.replace("/login")}>Go to Log in</LinkText>}
      />
    );
  }

  return (
    <AuthScreen title="Choose a new password" shake={failures}>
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
