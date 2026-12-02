import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthScreen, PasswordField } from "../../components/AuthScreen";
import { Clink } from "../../components/brand/Clink";
import { Body, Button, ErrorText, Heading, LinkText, TextField } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { authErrorMessage } from "../../lib/auth-errors";
import { isValidEmail } from "../../lib/validation";

export default function SignupScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState<string | null>(null);

  async function resend() {
    if (!sentTo) return;
    const { error } = await authClient.sendVerificationEmail({ email: sentTo, callbackURL: "/" });
    setResent(error ? authErrorMessage(error) : "Email sent again.");
  }

  async function submit() {
    setFormError(null);
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setEmailError("Enter a valid email address");
      return;
    }
    setEmailError(null);
    setLoading(true);
    const { error } = await authClient.signUp.email({
      email: trimmed,
      password,
      name: trimmed.split("@")[0] ?? trimmed,
      callbackURL: "/",
    });
    setLoading(false);
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    setSentTo(trimmed);
  }

  if (sentTo) {
    return (
      <AuthScreen top={<Clink mood="cheer" size={120} />}>
        <Heading>Check your email</Heading>
        <Body>We sent a link to {sentTo}</Body>
        <Body muted>Open it on this device to confirm your email and log in.</Body>
        <Button title="Resend email" variant="secondary" onPress={resend} />
        {resent ? <Body muted>{resent}</Body> : null}
        <LinkText align="center" onPress={() => router.replace("/login")}>Back to Log in</LinkText>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <Heading>Create your account</Heading>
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
      <View style={{ gap: 6 }}>
        <PasswordField label="Password" value={password} onChangeText={setPassword} autoComplete="new-password" onSubmitEditing={submit} />
        <Body muted>At least 10 characters.</Body>
      </View>
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <Button title="Sign up" onPress={submit} loading={loading} />
      <LinkText align="center" onPress={() => router.replace("/login")}>Already have an account? Log in</LinkText>
    </AuthScreen>
  );
}
