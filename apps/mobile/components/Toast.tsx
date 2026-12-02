import Ionicons from "@expo/vector-icons/Ionicons";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { durations, easings, useMotionEnabled } from "../lib/motion";
import { useTheme } from "../lib/theme";
import { HIT, radius, space, type } from "../lib/tokens";
import { useInsets } from "./ui";

export type ToastTone = "neutral" | "success" | "danger";

export type ToastOptions = {
  message: string;
  tone?: ToastTone;
  action?: { label: string; onPress: () => void };
  /** ms; defaults to 3000, or 5000 with an action. */
  duration?: number;
};

export type ToastInput = string | ToastOptions;

type Queued = Required<Pick<ToastOptions, "message" | "tone" | "duration">> & Pick<ToastOptions, "action"> & { id: number };

const ToastContext = createContext<(toast: ToastInput) => void>(() => undefined);

/** A plain string ending in one of these words is a success. */
const SUCCESS = /(added|saved|updated|deleted|connected|changed|ignored)$/i;

export const TOAST_DURATION = 3000;
export const TOAST_ACTION_DURATION = 5000;
const RISE = 16;

/** Opacity plus, with motion, the rise from 16 px below (PRD §8.6). Exit moves only opacity. */
export function toastAnimatedStyle(opacity: number, rise: number, motion: boolean) {
  "worklet";
  return motion ? { opacity, transform: [{ translateY: (1 - rise) * RISE }] } : { opacity };
}

function normalise(input: ToastInput, id: number): Queued {
  const t = typeof input === "string" ? { message: input } : input;
  const tone = t.tone ?? (typeof input === "string" && SUCCESS.test(input) ? "success" : "neutral");
  const duration = t.duration ?? (t.action ? TOAST_ACTION_DURATION : TOAST_DURATION);
  return { id, message: t.message, tone, duration, action: t.action };
}

/** Toasts show one at a time, first in first out (PRD FR-15). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Queued[]>([]);
  const nextId = useRef(0);
  const current = queue[0];
  const { colors: c, floating } = useTheme();
  const insets = useInsets();
  const motion = useMotionEnabled();
  const opacity = useSharedValue(0);
  const rise = useSharedValue(0);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const remove = useCallback((id: number) => {
    setQueue((q) => (q[0]?.id === id ? q.slice(1) : q));
  }, []);

  const currentId = current?.id;
  const currentDuration = current?.duration;
  useEffect(() => {
    if (currentId === undefined || currentDuration === undefined) return;
    opacity.value = 0;
    rise.value = 0;
    // Reduced motion: fade 150 ms, no slide (PRD §8.5).
    const enter = motion ? durations.base : durations.fast;
    opacity.value = withTiming(1, { duration: enter, easing: easings.out });
    if (motion) rise.value = withTiming(1, { duration: durations.base, easing: easings.out });
    else rise.value = 1;
    const hide = setTimeout(() => {
      if (!motion) return remove(currentId);
      opacity.value = withTiming(0, { duration: durations.fast, easing: easings.in });
      exitTimer.current = setTimeout(() => remove(currentId), durations.fast);
    }, currentDuration);
    return () => {
      clearTimeout(hide);
      if (exitTimer.current) clearTimeout(exitTimer.current);
    };
  }, [currentId, currentDuration, motion, opacity, rise, remove]);

  const show = useCallback((input: ToastInput) => {
    nextId.current += 1;
    const toast = normalise(input, nextId.current);
    setQueue((q) => [...q, toast]);
  }, []);

  const pressed = useRef<number | null>(null);
  const onAction = useCallback(() => {
    if (!current?.action || pressed.current === current.id) return;
    pressed.current = current.id;
    current.action.onPress();
    remove(current.id);
  }, [current, remove]);

  const animated = useAnimatedStyle(() => toastAnimatedStyle(opacity.value, rise.value, motion));

  return (
    <ToastContext.Provider value={show}>
      <View style={{ flex: 1 }}>
        {children}
        {current ? (
          <View pointerEvents="box-none" style={[styles.wrap, { bottom: 96 + insets.bottom }]}>
            <Animated.View
              key={current.id}
              testID="toast"
              style={[styles.toast, { backgroundColor: c.inverse }, floating(), animated]}
            >
              {current.tone === "success" ? (
                <Ionicons testID="toast-icon-success" name="checkmark-circle" size={20} color={c.toastSuccessIcon} />
              ) : current.tone === "danger" ? (
                <Ionicons testID="toast-icon-danger" name="alert-circle" size={20} color={c.toastDangerIcon} />
              ) : null}
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier}
                style={[type.callout, styles.message, { color: c.onInverse }]}
              >
                {current.message}
              </Text>
              {current.action ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={current.action.label}
                  onPress={onAction}
                  hitSlop={{ top: 4, bottom: 4 }}
                  style={({ pressed: down }) => [styles.action, down ? { opacity: 0.6 } : null]}
                >
                  <Text maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier} style={[styles.actionLabel, { color: c.toastAction }]}>
                    {current.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </Animated.View>
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

/** `toast("Budget saved")` or `toast({ message, tone, action, duration })`. */
export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.lg, right: space.lg, alignItems: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    width: "100%",
    maxWidth: 480,
    minHeight: 52,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    borderRadius: radius.md,
  },
  message: { flex: 1, paddingVertical: space.md, paddingRight: space.sm },
  action: { minHeight: HIT, justifyContent: "center", alignItems: "flex-end", paddingHorizontal: space.sm },
  // ExtraBold 15 (PRD §8.6).
  actionLabel: { ...type.callout, fontFamily: type.headline.fontFamily },
});
