import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { easings, springs, useMotionEnabled } from "../lib/motion";
import { useTheme } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
import { IconButton, useInsets } from "./ui";

/**
 * A bottom sheet on RN Modal (works on web). Backdrop tap, drag down (native) and
 * Escape (web) close it. M11: backdrop fades, the sheet springs up and slides away.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
  footer,
  testID,
  titleLines,
  overlay,
}: {
  visible: boolean;
  onClose: () => void;
  /** Omit for a sheet with no title bar (the grabber stays; Escape, backdrop and drag still close it). */
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
  /** Clamp the title to this many lines with an ellipsis (e.g. 1 for a transaction description). */
  titleLines?: number;
  /** Drawn above the sheet inside the modal (confetti). */
  overlay?: ReactNode;
}) {
  const { colors: c, floating } = useTheme();
  const insets = useInsets();
  const motion = useMotionEnabled();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  if (!visible && mounted && !motion) setMounted(false);
  const [height, setHeight] = useState(640);
  const progress = useSharedValue(motion ? 0 : 1);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (!motion) return;
    if (visible) {
      drag.value = 0;
      progress.value = withSpring(1, springs.sheet);
      return;
    }
    progress.value = withTiming(0, { duration: 180, easing: easings.in });
    const t = setTimeout(() => setMounted(false), 190);
    return () => clearTimeout(t);
  }, [visible, motion, progress, drag]);

  useEffect(() => {
    if (!visible || Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, onClose]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Platform.OS !== "web" && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          drag.set(Math.max(0, g.dy));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 80) onClose();
          else drag.set(withSpring(0, springs.sheet));
        },
      }),
    [drag, onClose],
  );

  const backdrop = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.value)) }));
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * height + drag.value }] }));

  return (
    <Modal transparent visible={mounted} onRequestClose={onClose} animationType="none" statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }, motion ? backdrop : null]}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + space.lg }, floating(), motion ? sheet : null]}
        >
          <View {...pan.panHandlers}>
            <View style={[styles.grabber, { backgroundColor: c.surface3 }]} />
            {title === undefined ? (
              <View style={styles.bare} />
            ) : (
              <View style={styles.header}>
                <Text accessibilityRole="header" numberOfLines={titleLines} ellipsizeMode="tail" style={[type.title2, { color: c.text, flex: 1 }]}>
                  {title}
                </Text>
                <IconButton icon="close" accessibilityLabel="Close" onPress={onClose} size={36} />
              </View>
            )}
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
        {overlay}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "85%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  grabber: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  bare: { height: 12 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, gap: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
});
