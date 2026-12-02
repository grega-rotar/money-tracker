import Ionicons from "@expo/vector-icons/Ionicons";
import { Children, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type SwitchProps,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import type { IoniconName } from "../lib/category-style";
import { easings, springs, useMotionEnabled } from "../lib/motion";
import { useColors, useTheme, type Colors } from "../lib/theme";
import { lip, radius, space, type } from "../lib/tokens";
import { Chunky } from "./Chunky";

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
  divider = false,
  overlay,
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
  /** Pushed screens: a 2 px `outline` line under the header once scrolled past 8 (PRD UI-006). */
  divider?: boolean;
  /** Drawn over the whole screen, header and footer included (celebration confetti). */
  overlay?: ReactNode;
}) {
  const { colors: c, floating } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (divider) {
      const past = e.nativeEvent.contentOffset.y > 8;
      if (past !== scrolled) setScrolled(past);
    }
    onScroll?.(e);
  };
  const insets = useInsets();
  const gutter = useGutter();
  const content = [styles.screen, { paddingHorizontal: gutter, paddingBottom: fab ? 112 : footer ? space.xxl : space.x4 }];
  const body = scroll ? (
    <ScrollView
      testID="screen-scroll"
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={content}
      keyboardShouldPersistTaps="handled"
      onScroll={divider || onScroll ? handleScroll : undefined}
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
      {divider && scrolled ? <View testID="header-divider" style={{ height: 2, backgroundColor: c.outline }} /> : null}
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: c.surface, paddingBottom: space.lg + insets.bottom },
            floating(),
          ]}
        >
          <View style={[styles.footerInner, { paddingHorizontal: gutter }]}>{footer}</View>
        </View>
      ) : null}
      {fab}
      {overlay}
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

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

/** The amount input shrinks long numbers down to this share of its 44 px size (PRD FR-18). */
export const AMOUNT_MIN_FONT_SCALE = 0.6;
/** Average advance of a Nunito Black tabular digit, as a share of the font size. */
const DIGIT_ADVANCE = 0.62;

/**
 * `adjustsFontSizeToFit` for the amount input: RN's TextInput has no such prop, so the
 * scale comes from the room left in the field and the number of characters, clamped to
 * [AMOUNT_MIN_FONT_SCALE, 1].
 */
export function amountFontScale(available: number, chars: number, fontSize = type.amountInput.fontSize): number {
  if (available <= 0 || chars <= 0) return 1;
  return Math.min(1, Math.max(AMOUNT_MIN_FONT_SCALE, available / (chars * DIGIT_ADVANCE * fontSize)));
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
  const motion = useMotionEnabled();
  const [focused, setFocused] = useState(false);
  const amount = variant === "amount";
  const off = props.editable === false;
  const border = error ? c.danger : focused ? c.primary : c.outlineStrong;
  const ring = error ? c.dangerSoft : focused ? c.primarySoft : null;
  // Error shake: ±6 px over 400 ms, motion only (PRD §8.6).
  const shake = useSharedValue(0);
  useEffect(() => {
    if (!error || !motion) return;
    const step = { duration: 400 / 6 };
    shake.value = withSequence(withTiming(-6, step), withTiming(6, step), withTiming(-6, step), withTiming(6, step), withTiming(-3, step), withTiming(0, step));
  }, [error, motion, shake]);
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  // Amount: every change of the text pops the number (PRD UI-010), motion only.
  const pop = useSharedValue(1);
  const lastValue = useRef(props.value);
  useEffect(() => {
    if (lastValue.current === props.value) return;
    lastValue.current = props.value;
    if (!amount || !motion) return;
    pop.value = withSequence(withTiming(1.06, { duration: 80 }), withSpring(1, springs.pop));
  }, [amount, motion, props.value, pop]);
  const popping = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const [boxWidth, setBoxWidth] = useState(0);
  const [prefixWidth, setPrefixWidth] = useState(0);
  const chars = Math.max((props.value ?? "").length, (props.placeholder ?? "").length);
  // Box padding 14 + border 2 on each side, the prefix and its 8 px gap.
  const room = boxWidth - 32 - (prefixWidth ? prefixWidth + space.sm : 0);
  const fit = amount && boxWidth ? amountFontScale(room, chars) : 1;
  // The amount input hugs its number (centred with the prefix), up to the room left.
  const amountWidth = boxWidth ? Math.min(room, Math.ceil(chars * DIGIT_ADVANCE * type.amountInput.fontSize * fit) + 24) : undefined;
  const textStyle = amount
    ? fit < 1
      ? { ...type.amountInput, fontSize: type.amountInput.fontSize * fit, lineHeight: type.amountInput.lineHeight * fit }
      : type.amountInput
    : type.body;
  return (
    <View style={styles.field}>
      {hideLabel ? null : (
        <Text maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier} style={[type.callout, { color: c.text }]}>
          {label}
        </Text>
      )}
      <Animated.View style={motion ? shaking : null}>
        {ring ? (
          <View
            testID={error ? "field-error-ring" : "field-focus-ring"}
            pointerEvents="none"
            style={[styles.fieldRing, { borderColor: ring }]}
          />
        ) : null}
        <View
          testID="field-box"
          onLayout={amount ? (e) => setBoxWidth(e.nativeEvent.layout.width) : undefined}
          style={[
            styles.inputWrap,
            { backgroundColor: off ? c.surface2 : c.surface, borderColor: border },
            amount && styles.inputWrapAmount,
            props.multiline && { minHeight: 96, alignItems: "flex-start", paddingVertical: 12 },
          ]}
        >
          {icon ? <Ionicons name={icon} size={20} color={c.muted} /> : null}
          {prefix ? (
            <Text
              accessible={false}
              onLayout={amount ? (e) => setPrefixWidth(e.nativeEvent.layout.width) : undefined}
              maxFontSizeMultiplier={type.displaySm.maxFontSizeMultiplier}
              style={[amount ? type.displaySm : type.body, { color: c.muted }]}
            >
              {prefix}
            </Text>
          ) : null}
          <AnimatedTextInput
            accessibilityLabel={label}
            placeholderTextColor={c.muted}
            maxFontSizeMultiplier={textStyle.maxFontSizeMultiplier}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              textStyle,
              styles.input,
              amount && { textAlign: "center", flexGrow: 0, flexBasis: "auto", minWidth: 80, width: amountWidth },
              { color: off ? c.muted : c.text },
              noOutline,
              props.multiline && { minHeight: 72, textAlignVertical: "top" },
              style,
              amount && motion ? popping : null,
            ]}
            {...props}
          />
          {right}
        </View>
      </Animated.View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.errorRow}>
      <Ionicons name="alert-circle" size={16} color={c.danger} accessible={false} />
      <Text accessibilityRole="alert" maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier} style={[type.callout, { color: c.danger, flexShrink: 1 }]}>
        {children}
      </Text>
    </View>
  );
}

export type ButtonVariant = "primary" | "secondary" | "success" | "gold" | "danger" | "dangerSolid" | "ghost";
export type ButtonSize = "lg" | "md" | "sm";

/** Face, lip, label and border per variant (PRD §8.6 Button table). */
export function buttonColors(variant: ButtonVariant, c: Colors): { face: string; lip: string | null; fg: string; border: string | null } {
  switch (variant) {
    case "secondary":
      return { face: c.surface, lip: c.outline, fg: c.primaryText, border: c.outline };
    case "success":
      return { face: c.mint, lip: c.mintLip, fg: c.onMint, border: null };
    case "gold":
      return { face: c.gold, lip: c.goldLip, fg: c.onGold, border: null };
    case "danger":
      return { face: c.surface, lip: c.dangerOutline, fg: c.danger, border: c.dangerOutline };
    case "dangerSolid":
      return { face: c.dangerSolid, lip: c.dangerLip, fg: c.onDanger, border: null };
    case "ghost":
      return { face: "transparent", lip: null, fg: c.primaryText, border: null };
    default:
      return { face: c.primary, lip: c.primaryLip, fg: c.onPrimary, border: null };
  }
}

/** Face min height, lip depth, radius, padding and label per size (PRD §8.6). */
const BUTTON_SIZES = {
  lg: { face: 52, lip: lip.button, radius: radius.md, padX: 24, label: type.button, icon: 20 },
  md: { face: 44, lip: lip.button, radius: radius.md, padX: 20, label: type.button, icon: 20 },
  sm: { face: 36, lip: lip.buttonSm, radius: radius.sm, padX: 14, label: type.buttonSm, icon: 16 },
} as const;

function LoadingDot({ index, color, motion }: { index: number; color: string; motion: boolean }) {
  const s = useSharedValue(motion ? 0.6 : 1);
  useEffect(() => {
    if (!motion) return;
    s.value = withDelay(index * 120, withRepeat(withTiming(1, { duration: 300, easing: easings.inOut }), -1, true));
    return () => cancelAnimation(s);
  }, [motion, s, index]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[styles.loadingDot, { backgroundColor: color }, motion ? style : null]} />;
}

/** Three 6 px dots, scale .6 → 1 over a 600 ms loop, staggered 120 ms. */
function LoadingDots({ color }: { color: string }) {
  const motion = useMotionEnabled();
  return (
    <View testID="button-loading-dots" accessible={false} style={styles.loadingDots}>
      {[0, 1, 2].map((i) => (
        <LoadingDot key={i} index={i} color={color} motion={motion} />
      ))}
    </View>
  );
}

export function Button({
  title,
  onPress,
  loading,
  variant = "primary",
  disabled,
  icon,
  size = "lg",
  fullWidth = true,
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: ButtonVariant;
  disabled?: boolean;
  icon?: IoniconName;
  size?: ButtonSize;
  fullWidth?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const dims = BUTTON_SIZES[size];
  const colors = buttonColors(variant, c);
  const fg = disabled ? c.disabledText : colors.fg;
  const off = Boolean(disabled || loading);
  // The width with the title, so the loading dots don't make the button jump.
  const [measured, setMeasured] = useState<number | null>(null);
  const small = size === "sm";
  return (
    <Chunky
      testID={testID}
      faceTestID={testID ? `${testID}-face` : undefined}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      disabled={off}
      onPress={onPress}
      haptic={variant === "dangerSolid" ? "impactMedium" : "selection"}
      lipColor={disabled || variant === "ghost" ? null : colors.lip}
      depth={variant === "ghost" ? 0 : dims.lip}
      radius={dims.radius}
      hitSlop={small ? { top: 5, bottom: 5 } : undefined}
      style={!fullWidth ? { alignSelf: "flex-start" } : null}
      onFaceLayout={loading ? undefined : (e) => setMeasured(e.nativeEvent.layout.width)}
      faceStyle={[
        styles.buttonFace,
        { minHeight: dims.face, paddingHorizontal: dims.padX, backgroundColor: disabled ? c.surface3 : colors.face },
        colors.border && !disabled ? { borderWidth: 2, borderColor: colors.border } : null,
        loading && measured ? { minWidth: measured } : null,
      ]}
      pressedFaceStyle={variant === "ghost" ? { backgroundColor: c.surface3 } : null}
    >
      {loading ? (
        <LoadingDots color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Ionicons name={icon} size={dims.icon} color={fg} /> : null}
          <Text numberOfLines={1} maxFontSizeMultiplier={dims.label.maxFontSizeMultiplier} style={[dims.label, { color: fg }]}>
            {title}
          </Text>
        </View>
      )}
    </Chunky>
  );
}

export function LinkText({ children, onPress, align }: { children: ReactNode; onPress: () => void; align?: "center" | "left" }) {
  const c = useColors();
  return (
    <Text
      accessibilityRole="link"
      onPress={onPress}
      maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier}
      style={[type.callout, styles.link, { color: c.primaryText, textAlign: align ?? "left" }]}
    >
      {children}
    </Text>
  );
}

/** An Ionicon or custom `art` (e.g. a decorative `AiMark`) in the icon slot, never both. */
export type IconOrArt = { icon: IoniconName; art?: never } | { art: ReactNode; icon?: never };

export function IconButton({
  icon,
  art,
  accessibilityLabel,
  onPress,
  variant = "soft",
  size = 48,
  iconColor,
  disabled,
  testID,
}: IconOrArt & {
  accessibilityLabel: string;
  onPress: () => void;
  variant?: "soft" | "plain" | "primary";
  /** The face size; 48 by default (PRD §8.6). Smaller faces get hitSlop up to 48. */
  size?: number;
  iconColor?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const face = variant === "primary" ? c.primary : variant === "soft" ? c.surface2 : "transparent";
  const lipColor = variant === "primary" ? c.primaryLip : variant === "soft" ? c.outline : null;
  const fg = iconColor ?? (variant === "primary" ? c.onPrimary : c.primaryText);
  const slop = Math.max(0, (48 - size) / 2);
  return (
    <Chunky
      testID={testID}
      faceTestID={testID ? `${testID}-face` : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      lipColor={disabled ? null : lipColor}
      depth={lipColor ? lip.icon : 0}
      radius={ICON_RADIUS}
      hitSlop={slop ? slop : undefined}
      style={disabled ? { opacity: 0.4 } : null}
      faceStyle={[styles.iconFace, { width: size, minHeight: size, backgroundColor: face }]}
      pressedFaceStyle={variant === "plain" ? { backgroundColor: c.surface3 } : null}
    >
      {art ?? <Ionicons name={icon!} size={Math.round(size / 2)} color={fg} />}
    </Chunky>
  );
}

const ICON_RADIUS = 14;

export function Card({
  children,
  onPress,
  style,
  testID,
  accessibilityLabel,
  padded = true,
  lipped = false,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
  padded?: boolean;
  /** A static card that still sits on a 4 dp `outline` lip (chunky look, nothing to press). */
  lipped?: boolean;
}) {
  const c = useColors();
  const face = [styles.card, { backgroundColor: c.surface, borderColor: c.outline }, !padded && { padding: 0 }, style];
  if (onPress) {
    return (
      <Chunky
        testID={testID}
        faceTestID={testID ? `${testID}-face` : undefined}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        lipColor={c.outline}
        depth={lip.card}
        pressDepth={3}
        radius={radius.lg}
        faceStyle={face}
      >
        {children}
      </Chunky>
    );
  }
  if (lipped) {
    return (
      <View testID={testID ? `${testID}-lip` : undefined} style={{ backgroundColor: c.outline, borderRadius: radius.lg, paddingBottom: lip.card }}>
        <View testID={testID} style={face}>
          {children}
        </View>
      </View>
    );
  }
  return (
    <View testID={testID} style={face}>
      {children}
    </View>
  );
}

/**
 * One static card holding rows, with 2 px dividers between them inset past the avatar.
 */
export function ListGroup({ children, inset = 68, testID, style }: { children: ReactNode; inset?: number; testID?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const items = Children.toArray(children).filter((x) => isValidElement(x) || typeof x === "string");
  return (
    <View testID={testID} style={[styles.listGroup, { backgroundColor: c.surface, borderColor: c.outline }, style]}>
      {items.map((child, i) => (
        <View key={isValidElement(child) && child.key != null ? child.key : i}>
          {i > 0 ? <View style={[styles.hairline, { marginLeft: inset, backgroundColor: c.surface2 }]} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

/**
 * Every Switch except the locked `Expense` switch (PRD §8.6): Grape on, `outlineStrong`
 * off, a `surface` thumb, 40% opacity when disabled.
 */
export function ThemedSwitch({ style, disabled, ...props }: SwitchProps) {
  const c = useColors();
  // Web: react-native-web renders a role="switch" checkbox input and forwards the ref to
  // it. Mirror the state into aria-checked there, and keep the wrapper free of a second
  // switch role.
  const input = useRef<unknown>(null);
  const checked = Boolean(props.value);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    (input.current as HTMLElement | null)?.setAttribute?.("aria-checked", String(checked));
  }, [checked]);
  return (
    <Switch
      ref={input as never}
      accessibilityRole={Platform.OS === "web" ? undefined : "switch"}
      trackColor={{ true: c.primary, false: c.outlineStrong }}
      thumbColor={c.surface}
      ios_backgroundColor={c.outlineStrong}
      disabled={disabled}
      style={[disabled ? { opacity: 0.4 } : null, style]}
      {...(Platform.OS === "web" ? ({ activeThumbColor: c.surface } as object) : {})}
      {...props}
    />
  );
}

export const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingTop: space.sm, gap: space.lg, maxWidth: 720, width: "100%", alignSelf: "center" },
  header: { paddingTop: space.sm, paddingBottom: space.sm, maxWidth: 720, width: "100%", alignSelf: "center" },
  footer: { paddingTop: space.md },
  footerInner: { maxWidth: 720, width: "100%", alignSelf: "center", gap: space.sm },
  sectionLabel: { flexDirection: "row", alignItems: "center", marginTop: space.sm, marginBottom: -space.sm },
  field: { gap: space.sm },
  fieldRing: { position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderWidth: 4, borderRadius: radius.md + 4 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: 14,
  },
  inputWrapAmount: { minHeight: 80, justifyContent: "center" },
  input: { flex: 1, minWidth: 0, paddingVertical: 0, alignSelf: "stretch" },
  errorRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  buttonFace: { alignItems: "center", justifyContent: "center" },
  buttonInner: { flexDirection: "row", alignItems: "center", gap: space.sm },
  loadingDots: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22 },
  loadingDot: { width: 6, height: 6, borderRadius: 3 },
  iconFace: { alignItems: "center", justifyContent: "center" },
  link: { paddingVertical: 12 },
  card: { borderRadius: radius.lg, borderWidth: 2, padding: space.xl, gap: space.md },
  listGroup: { borderRadius: radius.lg, borderWidth: 2, overflow: "hidden" },
  hairline: { height: 2 },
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
