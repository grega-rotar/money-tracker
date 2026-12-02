import Ionicons from "@expo/vector-icons/Ionicons";
import { Children, isValidElement, useContext, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import type { IoniconName } from "../lib/category-style";
import { useColors, useTheme } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
import { PressableScale } from "./motion";

/** Safe-area insets, or zeros where no provider exists (unit tests). */
export function useInsets() {
  return useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0, left: 0, right: 0 };
}

/** 16 on phones, 24 from 600 wide. */
export function useGutter() {
  return useWindowDimensions().width >= 600 ? space.xxl : space.lg;
}

const noOutline = Platform.OS === "web" ? ({ outlineWidth: 0 } as TextStyle) : null;

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  header,
  footer,
  fab,
  onScroll,
  safeTop = true,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Native pull-to-refresh (web shows its own Refresh button). */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Rendered above the scrolling content. */
  header?: ReactNode;
  /** A sticky bottom area (form buttons, review totals). */
  footer?: ReactNode;
  /** A floating action button, drawn over the content. */
  fab?: ReactNode;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Pad for the status bar. Off for screens under a native header. */
  safeTop?: boolean;
}) {
  const { colors: c, elevation } = useTheme();
  const insets = useInsets();
  const gutter = useGutter();
  const content = [styles.screen, { paddingHorizontal: gutter, paddingBottom: fab ? 112 : footer ? space.xxl : space.x4 }];
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={content}
      keyboardShouldPersistTaps="handled"
      onScroll={onScroll}
      scrollEventThrottle={16}
      refreshControl={
        onRefresh && Platform.OS !== "web" ? (
          <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={c.muted} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, content]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: c.background, paddingTop: safeTop ? insets.top : 0 }}
    >
      {header ? <View style={[styles.header, { paddingHorizontal: gutter }]}>{header}</View> : null}
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: c.surface, paddingBottom: space.lg + insets.bottom },
            elevation(2),
          ]}
        >
          <View style={[styles.footerInner, { paddingHorizontal: gutter }]}>{footer}</View>
        </View>
      ) : null}
      {fab}
    </KeyboardAvoidingView>
  );
}

export function Heading({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={[type.title1, { color: c.text }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text style={[type.body, { color: muted ? c.muted : c.text }, style]}>{children}</Text>;
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.sectionLabel}>
      <Text style={[type.overline, { color: c.muted, flex: 1 }]}>{children}</Text>
      {right}
    </View>
  );
}

export function TextField({
  label,
  error,
  variant = "default",
  prefix,
  icon,
  right,
  hideLabel,
  onFocus,
  onBlur,
  style,
  ...props
}: TextInputProps & {
  label: string;
  error?: string | null;
  /** `amount`: big centred tabular number with the currency symbol in front. */
  variant?: "default" | "amount";
  prefix?: string;
  icon?: IoniconName;
  right?: ReactNode;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
}) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  const amount = variant === "amount";
  const ring = error ? c.danger : focused ? c.primary : "transparent";
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Text style={[type.caption, { color: c.muted }]}>{label}</Text>}
      <View
        style={[
          styles.inputWrap,
          { backgroundColor: c.surface2, borderColor: ring },
          amount && styles.inputWrapAmount,
          props.multiline && { height: undefined, minHeight: 96, alignItems: "flex-start", paddingVertical: 12 },
        ]}
      >
        {icon ? <Ionicons name={icon} size={20} color={c.muted} /> : null}
        {prefix ? (
          <Text accessible={false} style={[amount ? type.displaySm : type.body, { color: c.muted }]}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            amount ? type.displaySm : type.body,
            styles.input,
            amount && { textAlign: "center", flexGrow: 0, minWidth: 80 },
            { color: c.text },
            noOutline,
            props.multiline && { height: undefined, minHeight: 72, textAlignVertical: "top" },
            style,
          ]}
          {...props}
        />
        {right}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <Text accessibilityRole="alert" style={[type.callout, { color: c.danger }]}>
      {children}
    </Text>
  );
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "dangerSolid" | "ghost";

export function Button({
  title,
  onPress,
  loading,
  variant = "primary",
  disabled,
  icon,
  size = "md",
  fullWidth = true,
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: ButtonVariant;
  disabled?: boolean;
  icon?: IoniconName;
  size?: "md" | "sm";
  fullWidth?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const palette: Record<ButtonVariant, { bg: string; fg: string }> = {
    primary: { bg: c.primary, fg: c.onPrimary },
    secondary: { bg: c.surface2, fg: c.text },
    danger: { bg: c.dangerSoft, fg: c.danger },
    dangerSolid: { bg: c.dangerSolid, fg: c.onDanger },
    ghost: { bg: "transparent", fg: c.primary },
  };
  const { bg, fg } = palette[variant];
  const off = Boolean(disabled || loading);
  const small = size === "sm";
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      disabled={off}
      onPress={onPress}
      scaleTo={0.97}
      hitSlop={small ? 6 : undefined}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSm,
        !fullWidth && { alignSelf: "flex-start" },
        { backgroundColor: bg, opacity: disabled && !loading ? 0.45 : pressed && variant === "ghost" ? 0.6 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={small ? 16 : 20} color={fg} /> : null}
          <Text numberOfLines={1} style={[type.callout, { fontWeight: "600", color: fg }]}>
            {title}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

export function LinkText({ children, onPress, align }: { children: ReactNode; onPress: () => void; align?: "center" | "left" }) {
  const c = useColors();
  return (
    <Text
      accessibilityRole="link"
      onPress={onPress}
      style={[type.callout, styles.link, { color: c.primary, textAlign: align ?? "left" }]}
    >
      {children}
    </Text>
  );
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = "soft",
  size = 44,
  iconColor,
  disabled,
}: {
  icon: IoniconName;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: "soft" | "plain" | "primary";
  size?: number;
  iconColor?: string;
  disabled?: boolean;
}) {
  const c = useColors();
  const bg = variant === "primary" ? c.primary : variant === "soft" ? c.surface2 : "transparent";
  const fg = iconColor ?? (variant === "primary" ? c.onPrimary : c.text);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.92}
      hitSlop={Math.max(4, (48 - size) / 2)}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Ionicons name={icon} size={Math.round(size / 2)} color={fg} />
    </PressableScale>
  );
}

export function Card({
  children,
  onPress,
  style,
  testID,
  accessibilityLabel,
  padded = true,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
  padded?: boolean;
}) {
  const { colors: c, elevation } = useTheme();
  const base = [styles.card, !padded && { padding: 0 }, { backgroundColor: c.surface }, elevation(1), style];
  if (onPress) {
    return (
      <PressableScale testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} scaleTo={0.98} style={base}>
        {children}
      </PressableScale>
    );
  }
  return (
    <View testID={testID} style={base}>
      {children}
    </View>
  );
}

/**
 * One surface card holding rows, with hairlines between them inset past the avatar.
 * Replaces the old bordered lists.
 */
export function ListGroup({ children, inset = 68, testID, style }: { children: ReactNode; inset?: number; testID?: string; style?: StyleProp<ViewStyle> }) {
  const { colors: c, elevation } = useTheme();
  const items = Children.toArray(children).filter((x) => isValidElement(x) || typeof x === "string");
  return (
    <View testID={testID} style={[styles.listGroup, { backgroundColor: c.surface }, elevation(1), style]}>
      {items.map((child, i) => (
        <View key={isValidElement(child) && child.key != null ? child.key : i}>
          {i > 0 ? <View style={[styles.hairline, { marginLeft: inset, backgroundColor: c.outline }]} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingTop: space.sm, gap: space.lg, maxWidth: 720, width: "100%", alignSelf: "center" },
  header: { paddingTop: space.sm, paddingBottom: space.sm, maxWidth: 720, width: "100%", alignSelf: "center" },
  footer: { paddingTop: space.md },
  footerInner: { maxWidth: 720, width: "100%", alignSelf: "center", gap: space.sm },
  sectionLabel: { flexDirection: "row", alignItems: "center", marginTop: space.sm, marginBottom: -space.sm },
  field: { gap: 6 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: 14,
  },
  inputWrapAmount: { height: 72, justifyContent: "center" },
  input: { flex: 1, minWidth: 0, paddingVertical: 0, height: "100%" },
  button: {
    minHeight: 52,
    borderRadius: radius.lg,
    paddingHorizontal: space.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonSm: { minHeight: 36, borderRadius: radius.pill, paddingHorizontal: 14 },
  buttonInner: { flexDirection: "row", alignItems: "center", gap: space.sm },
  link: { fontWeight: "600", paddingVertical: 12 },
  card: { borderRadius: radius.xl, padding: space.xl, gap: space.md },
  listGroup: { borderRadius: radius.lg, overflow: "hidden" },
  hairline: { height: StyleSheet.hairlineWidth },
});

/**
 * The header of a modal screen: a grabber on native, the title on the left and a Close
 * button on the right.
 */
export function SheetHeader({ title, onClose, right }: { title: string; onClose: () => void; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      {Platform.OS === "ios" ? <View style={{ width: 36, height: 4, borderRadius: 2, alignSelf: "center", backgroundColor: c.surface3 }} /> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={[type.title2, { color: c.text, flex: 1 }]}>
          {title}
        </Text>
        {right}
        <IconButton icon="close" accessibilityLabel="Close" onPress={onClose} size={36} />
      </View>
    </View>
  );
}

/** Top padding for a modal screen: none on iOS (page sheet), the status bar elsewhere. */
export const MODAL_SAFE_TOP = Platform.OS !== "ios";
