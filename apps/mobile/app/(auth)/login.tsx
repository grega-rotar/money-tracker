import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, PasswordField } from "../../components/AuthScreen";
import { Button, ErrorText, LinkText, TextField } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { authErrorMessage } from "../../lib/auth-errors";
import { haptics } from "../../lib/motion";
import { isValidEmail } from "../../lib/validation";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Counts failed sign-ins, so every failure shakes the form again.
  const [failures, setFailures] = useState(0);

  async function submit() {
    setFormError(null);
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setEmailError("Enter a valid email address");
      haptics.error();
      return;
    }
    setEmailError(null);
    setLoading(true);
    const { error } = await authClient.signIn.email({ email: trimmed, password });
    setLoading(false);
    if (error) {
      setFormError(authErrorMessage(error));
      setFailures((n) => n + 1);
      haptics.error();
    }
    // On success the session store updates and the root layout switches to the tabs.
  }

  return (
    <AuthScreen
      title={["Log in to", "Money Tracker"]}
      subtitle="Welcome back. Your money, at a glance."
      shake={failures}
      links={
        <>
          <LinkText align="center" onPress={() => router.push("/forgot-password")}>Forgot password?</LinkText>
          <LinkText align="center" onPress={() => router.replace("/signup")}>New here? Sign up</LinkText>
        </>
      }
    >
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
      />
      <PasswordField label="Password" value={password} onChangeText={setPassword} autoComplete="current-password" onSubmitEditing={submit} />
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button testID="auth-submit" title="Log in" onPress={submit} loading={loading} />
    </AuthScreen>
  );
}
