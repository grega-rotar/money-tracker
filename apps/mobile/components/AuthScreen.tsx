import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { useColors } from "../lib/theme";
import { space } from "../lib/tokens";
import { Logo } from "./brand/Logo";
import { FadeIn } from "./motion";
import { IconButton, TextField, useGutter, useInsets } from "./ui";

/** Sign-in family layout: vertically centred, 420 wide, mark on top. */
export function AuthScreen({ children, top }: { children: ReactNode; top?: ReactNode }) {
  const c = useColors();
  const insets = useInsets();
  const gutter = useGutter();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.x4, paddingBottom: insets.bottom + space.x4, paddingHorizontal: gutter }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.inner}>
        <FadeIn>{top ?? <Logo size={72} />}</FadeIn>
        <FadeIn delay={60} style={{ gap: space.lg }}>
          {children}
        </FadeIn>
      </View>
    </ScrollView>
  );
}

/** A password input with a show/hide eye that is not part of the input's label. */
export function PasswordField({ label, error, ...props }: TextInputProps & { label: string; error?: string | null }) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      label={label}
      error={error}
      secureTextEntry={!shown}
      autoCapitalize="none"
      right={
        <IconButton
          icon={shown ? "eye-off-outline" : "eye-outline"}
          accessibilityLabel={shown ? "Hide password" : "Show password"}
          onPress={() => setShown((s) => !s)}
          variant="plain"
          size={36}
        />
      }
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center" },
  inner: { width: "100%", maxWidth: 420, alignSelf: "center", gap: space.xxl },
});
