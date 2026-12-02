import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen } from "../../components/AuthScreen";
import { Clink } from "../../components/brand/Clink";
import { Body, Button, LinkText, TextField } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { appUrl } from "../../lib/links";
import { haptics } from "../../lib/motion";
import { isValidEmail } from "../../lib/validation";

export const RESET_SENT = "If an account exists for that email, we sent a reset link.";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setEmailError("Enter a valid email address");
      haptics.error();
      return;
    }
    setEmailError(null);
    setLoading(true);
    // The answer is the same whatever happens, so the app never reveals which emails exist.
    await authClient.requestPasswordReset({ email: trimmed, redirectTo: appUrl("/reset-password") });
    setLoading(false);
    setSent(true);
  }

  return (
    <AuthScreen
      top={sent ? <Clink mood="cheer" size={120} /> : undefined}
      title="Reset your password"
      subtitle={sent ? <Body>{RESET_SENT}</Body> : "Enter your email and we'll send you a link to choose a new password."}
      links={<LinkText align="center" onPress={() => router.replace("/login")}>Back to Log in</LinkText>}
    >
      {sent ? null : (
        <>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
            placeholder="you@example.com"
            error={emailError}
            onSubmitEditing={submit}
          />
          <Button title="Send reset link" onPress={submit} loading={loading} />
        </>
      )}
    </AuthScreen>
  );
}
