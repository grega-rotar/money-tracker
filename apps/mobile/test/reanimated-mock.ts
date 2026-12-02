// A small stand-in for react-native-reanimated under Jest. Reanimated 4.7's own mock
// initialises its native module and throws in Jest, so this covers the APIs the app
// uses: every animation resolves to its end value at once.
import { createElement, forwardRef, useRef, type ComponentType } from "react";
import { Easing as RNEasing, Pressable, ScrollView, Text, View } from "react-native";

const id = <T,>(x: T) => x;
const builder = (): unknown =>
  new Proxy(
    {},
    {
      get: () => () => builder(),
    },
  );

// Animated props (from `useAnimatedProps`) land on the wrapped component as plain props.
const createAnimatedComponent = <P extends object>(C: ComponentType<P>) => {
  const A = forwardRef<unknown, P & { animatedProps?: object }>(({ animatedProps, ...rest }, ref) =>
    createElement(C as ComponentType<object>, { ...rest, ...(animatedProps ?? {}), ref }),
  );
  A.displayName = `Animated(${C.displayName ?? C.name ?? "Component"})`;
  return A;
};

const Animated = {
  View,
  Text,
  ScrollView,
  Pressable,
  createAnimatedComponent,
};

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  // Stable across renders like the real hook, so a value set in a handler shows on the next render.
  useSharedValue: <T,>(value: T) => {
    const ref = useRef<{ value: T; set: (v: T) => void; get: () => T } | null>(null);
    if (!ref.current) {
      const sv = {
        value,
        set: (v: T) => void (sv.value = v),
        get: () => sv.value,
        addListener: () => undefined,
        removeListener: () => undefined,
      };
      ref.current = sv;
    }
    return ref.current;
  },
  useAnimatedStyle: (fn: () => object) => fn(),
  useAnimatedProps: (fn: () => object) => fn(),
  useReducedMotion: () => false,
  withTiming: id,
  withSpring: id,
  withDelay: (_ms: number, v: unknown) => v,
  withRepeat: id,
  withSequence: (...v: unknown[]) => v[v.length - 1],
  withDecay: (config: { velocity?: number }) => config?.velocity ?? 0,
  cancelAnimation: () => undefined,
  runOnJS: id,
  useAnimatedReaction: () => undefined,
  useAnimatedRef: () => ({ current: null }),
  measure: () => null,
  isSharedValue: (v: unknown) => typeof v === "object" && v !== null && "value" in v && "get" in v,
  useDerivedValue: (fn: () => unknown) => ({ value: fn(), get: fn }),
  interpolate: (x: number, input: number[], output: number[]) => {
    const [i0, i1] = [input[0]!, input[input.length - 1]!];
    const [o0, o1] = [output[0]!, output[output.length - 1]!];
    const t = Math.min(1, Math.max(0, (x - i0) / (i1 - i0)));
    return o0 + (o1 - o0) * t;
  },
  Extrapolation: { CLAMP: "clamp", EXTEND: "extend", IDENTITY: "identity" },
  Easing: { ...RNEasing, bezier: () => (t: number) => t, linear: (t: number) => t },
  ReduceMotion: { System: "system", Always: "always", Never: "never" },
  FadeOut: builder(),
  FadeIn: builder(),
  ZoomIn: builder(),
  LinearTransition: builder(),
};
