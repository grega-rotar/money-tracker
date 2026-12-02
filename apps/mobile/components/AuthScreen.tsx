import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { useColors } from "../lib/theme";
import { radius, space } from "../lib/tokens";
import { FadeIn } from "./motion";
import { IconButton, TextField, useGutter, useInsets } from "./ui";

/** An abstract app mark: two stacked bars in the primary colour. No third-party logo. */
export function AppMark({ size = 64 }: { size?: number }) {
  const c = useColors();
  return (
    <View accessible={false} style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: c.primary }]}>
      <View style={{ width: size * 0.5, height: size * 0.12, borderRadius: size, backgroundColor: c.onPrimary, opacity: 0.55 }} />
      <View style={{ width: size * 0.5, height: size * 0.12, borderRadius: size, backgroundColor: c.onPrimary, marginTop: size * 0.08 }} />
      <View style={{ width: size * 0.28, height: size * 0.12, borderRadius: size, backgroundColor: c.onPrimary, marginTop: size * 0.08, alignSelf: "flex-start", marginLeft: size * 0.25 }} />
    </View>
  );
}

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
        <FadeIn>{top ?? <AppMark />}</FadeIn>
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
  mark: { alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
});
