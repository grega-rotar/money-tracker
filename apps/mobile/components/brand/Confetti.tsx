import { useEffect, useState } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDecay, withTiming } from "react-native-reanimated";
import { durations, useMotionEnabled } from "../../lib/motion";
import { useColors, type Colors } from "../../lib/theme";

/** 60 particles, 40 on web (low-end browsers), PRD §8.5. */
export const CONFETTI_COUNT = { native: 60, web: 40 } as const;

const COLOR_KEYS = ["primary", "gold", "mint", "coral", "primarySoft"] as const satisfies readonly (keyof Colors)[];
/** Spread around straight down from the top centre, in degrees. */
const SPREAD = 35;

type Particle = { color: (typeof COLOR_KEYS)[number]; velocity: number; fall: number; delay: number; spin: number; flip: number };

function makeParticles(count: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((Math.random() * 2 - 1) * SPREAD * Math.PI) / 180;
    const speed = 900 + Math.random() * 500;
    return {
      color: COLOR_KEYS[i % COLOR_KEYS.length]!,
      velocity: speed * Math.sin(angle),
      fall: 1600 + Math.random() * 600,
      delay: Math.random() * 0.15,
      spin: Math.random() < 0.5 ? -1 : 1,
      flip: Math.random(),
    };
  });
}

function Piece({ p, left, height, color }: { p: Particle; left: number; height: number; color: string }) {
  const x = useSharedValue(0);
  const y = useSharedValue(-20 - p.delay * 200);
  const t = useSharedValue(0);
  useEffect(() => {
    x.value = withDecay({ velocity: p.velocity, deceleration: 0.992 });
    y.value = withTiming(height, { duration: p.fall, easing: Easing.in(Easing.quad) });
    t.value = withTiming(1, { duration: p.fall });
  }, [p, height, x, y, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotateZ: `${p.spin * 720 * t.value}deg` },
      { rotateX: `${360 * ((t.value + p.flip) % 1)}deg` },
    ],
  }));
  return <Animated.View style={[styles.piece, { left, backgroundColor: color }, style]} />;
}

/**
 * One burst of confetti from the top centre (PRD playful redesign §8.5): 8×14 pieces in
 * primary, gold, mint, coral and primarySoft that spread ±35°, fall the window height
 * and spin. Decorative, never takes touches, unmounts after `durations.celebrate`.
 * Renders nothing when motion is disabled (FR-14).
 */
export function Confetti({ onDone }: { onDone?: () => void }) {
  const motion = useMotionEnabled();
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const [particles] = useState(() => makeParticles(Platform.OS === "web" ? CONFETTI_COUNT.web : CONFETTI_COUNT.native));
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!motion) return;
    const timer = setTimeout(() => {
      setDone(true);
      onDone?.();
    }, durations.celebrate);
    return () => clearTimeout(timer);
  }, [motion, onDone]);
  if (!motion || done) return null;
  return (
    <View
      testID="confetti"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={styles.root}
    >
      {particles.map((p, i) => (
        <Piece key={i} p={p} left={width / 2 - 4} height={height} color={c[p.color]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" },
  piece: { position: "absolute", top: 0, width: 8, height: 14, borderRadius: 3 },
});
