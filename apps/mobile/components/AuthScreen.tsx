import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { useColors } from "../lib/theme";
import { space } from "../lib/tokens";
import { Logo } from "./brand/Logo";
import Animated from "react-native-reanimated";
import { FadeIn } from "./motion/FadeIn";
import { RiseHeading } from "./motion/RiseHeading";
import { useShake } from "./motion/Shake";
import { Body, IconButton, TextField, useGutter, useInsets } from "./ui";

/**
 * Sign-in family layout (PRD UI-014), top to bottom: the 72 px logo (or `top`), the
 * `title1` heading (`title`, one string per line, masked line-rise with motion on), the muted
 * `subtitle`, the form (`children`: fields, errors and the primary button) and the `links`.
 * Vertically centred, at most 420 wide, on the `background` token. Each change of `shake`
 * to a new truthy value shakes the form ±6 px over 400 ms (motion only).
 */
export function AuthScreen({
  children,
  top,
  title,
  subtitle,
  links,
  shake,
}: {
  children?: ReactNode;
  top?: ReactNode;
  title?: string | readonly string[];
  subtitle?: ReactNode;
  links?: ReactNode;
  shake?: number;
}) {
  const c = useColors();
  const insets = useInsets();
  const gutter = useGutter();
  const shaking = useShake(shake);
  return (
    <ScrollView
      testID="auth-screen"
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.x4, paddingBottom: insets.bottom + space.x4, paddingHorizontal: gutter }]}
      keyboardShouldPersistTaps="handled"
    >
      <View testID="auth-inner" style={styles.inner}>
        <FadeIn>{top ?? <Logo size={72} />}</FadeIn>
        {title !== undefined || subtitle ? (
          <View style={styles.header}>
            {title !== undefined ? <RiseHeading lines={title} /> : null}
            {typeof subtitle === "string" ? <Body muted>{subtitle}</Body> : subtitle}
          </View>
        ) : null}
        <FadeIn delay={60}>
          <Animated.View testID="auth-form" style={[styles.form, shaking]}>
            {children}
          </Animated.View>
        </FadeIn>
        {links ? <View style={styles.links}>{links}</View> : null}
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
  header: { gap: 6 },
  form: { gap: space.lg },
  links: { gap: space.md },
});
