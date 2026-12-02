// A small stand-in for react-native-reanimated under Jest. Reanimated 4.7's own mock
// initialises its native module and throws in Jest, so this covers the APIs the app
// uses: every animation resolves to its end value at once.
import { useRef } from "react";
import { Easing as RNEasing, Pressable, ScrollView, Text, View } from "react-native";

const id = <T,>(x: T) => x;
const builder = (): unknown =>
  new Proxy(
    {},
    {
      get: () => () => builder(),
    },
  );

const Animated = {
  View,
  Text,
  ScrollView,
  Pressable,
  createAnimatedComponent: id,
};

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  // Stable across renders like the real hook, so a value set in a handler shows on the next render.
  useSharedValue: <T,>(value: T) => {
    const ref = useRef<{ value: T; set: (v: T) => void; get: () => T } | null>(null);
    if (!ref.current) {
      const sv = { value, set: (v: T) => void (sv.value = v), get: () => sv.value };
      ref.current = sv;
    }
    return ref.current;
  },
  useAnimatedStyle: (fn: () => object) => fn(),
  useReducedMotion: () => false,
  withTiming: id,
  withSpring: id,
  withDelay: (_ms: number, v: unknown) => v,
  withRepeat: id,
  withSequence: (...v: unknown[]) => v[v.length - 1],
  cancelAnimation: () => undefined,
  runOnJS: id,
  Easing: { ...RNEasing, bezier: () => (t: number) => t, linear: (t: number) => t },
  ReduceMotion: { System: "system", Always: "always", Never: "never" },
  FadeOut: builder(),
  FadeIn: builder(),
  ZoomIn: builder(),
  LinearTransition: builder(),
};
