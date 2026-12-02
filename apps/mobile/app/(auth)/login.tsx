import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthScreen, PasswordField } from "../../components/AuthScreen";
import { Body, Button, ErrorText, Heading, LinkText, TextField } from "../../components/ui";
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
    <AuthScreen>
      <View style={{ gap: 6 }}>
        <Heading>Log in to Money Tracker</Heading>
        <Body muted>Welcome back. Your money, at a glance.</Body>
      </View>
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
      <View style={{ alignItems: "flex-end", marginTop: -12 }}>
        <LinkText onPress={() => router.push("/forgot-password")}>Forgot password?</LinkText>
      </View>
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button title="Log in" onPress={submit} loading={loading} />
      <LinkText align="center" onPress={() => router.replace("/signup")}>New here? Sign up</LinkText>
    </AuthScreen>
  );
}
