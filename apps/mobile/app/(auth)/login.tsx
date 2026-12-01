import { router } from "expo-router";
import { useState } from "react";
import { Button, ErrorText, Heading, LinkText, Screen, TextField } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { authErrorMessage } from "../../lib/auth-errors";
import { isValidEmail } from "../../lib/validation";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setEmailError("Enter a valid email address");
      return;
    }
    setEmailError(null);
    setLoading(true);
    const { error } = await authClient.signIn.email({ email: trimmed, password });
    setLoading(false);
    if (error) setFormError(authErrorMessage(error));
    // On success the session store updates and the root layout switches to the tabs.
  }

  return (
    <Screen>
      <Heading>Log in to Money Tracker</Heading>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
        error={emailError}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      <LinkText onPress={() => router.push("/forgot-password")}>Forgot password?</LinkText>
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button title="Log in" onPress={submit} loading={loading} />
      <LinkText onPress={() => router.replace("/signup")}>New here? Sign up</LinkText>
    </Screen>
  );
}
