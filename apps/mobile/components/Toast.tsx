import Ionicons from "@expo/vector-icons/Ionicons";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";

const ToastContext = createContext<(message: string) => void>(() => undefined);

const SUCCESS = /(added|saved|updated|deleted|connected|changed|ignored)$/i;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const c = useColors();
  const motion = useMotionEnabled();
  const t = useSharedValue(0);
  const clear = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!message) return;
    t.value = 0;
    t.value = withTiming(1, { duration: 180, easing: easings.out });
    const hide = setTimeout(() => {
      t.value = withTiming(0, { duration: 150, easing: easings.in });
      clear.current = setTimeout(() => setMessage(null), motion ? 160 : 0);
    }, 3000);
    return () => {
      clearTimeout(hide);
      if (clear.current) clearTimeout(clear.current);
    };
  }, [message, seq, motion, t]);
  const show = useCallback((m: string) => {
    setMessage(m);
    setSeq((n) => n + 1);
  }, []);
  const animated = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * 12 }] }));
  return (
    <ToastContext.Provider value={show}>
      <View style={{ flex: 1 }}>
        {children}
        {message ? (
          <View pointerEvents="none" style={styles.wrap}>
            <Animated.View style={[styles.toast, { backgroundColor: c.text }, motion ? animated : null]}>
              {SUCCESS.test(message) ? <Ionicons name="checkmark-circle" size={18} color={c.background} /> : null}
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[type.callout, { color: c.background, fontWeight: "600" }]}>
                {message}
              </Text>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, bottom: 96, alignItems: "center" },
  toast: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 12, borderRadius: radius.pill },
});
