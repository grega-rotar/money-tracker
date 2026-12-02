import { useEffect, useId, useRef, useState } from "react";
import { Platform, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { easings, springs, useMotionEnabled } from "../../lib/motion";
import { useColors } from "../../lib/theme";

export type AiMarkState = "idle" | "thinking" | "done";

/** Constant colours inside the mark (PRD §8.8). */
export const AI_MARK_COLORS = {
  lip: "#3A1FD1",
  visor: "#1B1F3B",
  eye: "#22D3EE",
  ball: "#FFC21A",
  doneBall: "#34E0A1",
} as const;

/** Motion timings in ms (PRD §8.8). */
export const AI_MARK_MOTION = {
  blinkEvery: 4000,
  blink: 140,
  eyeSlide: 900,
  antennaPulse: 1000,
  headBob: 600,
  doneFade: 150,
  doneHold: 1200,
  settleFade: 220,
} as const;

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedRect = Animated.createAnimatedComponent(Rect);

// Animated SVG transforms: web takes a `transform` attribute, native takes RNSVG's `matrix` prop.
const WEB = Platform.OS === "web";
export function scaleTranslate(sx: number, sy: number, tx: number, ty: number): { transform?: string; matrix?: number[] } {
  "worklet";
  return WEB ? { transform: `matrix(${sx} 0 0 ${sy} ${tx} ${ty})` } : { matrix: [sx, 0, 0, sy, tx, ty] };
}

/**
 * The "Bot Buddy" AI mark (PRD playful redesign §8.8): a robot head with a dark visor
 * and two glowing eyes, used on every AI surface.
 *
 * - `idle`: blinks every 4 s at size ≥ 28, otherwise static.
 * - `thinking`: the eyes look left and right, the antenna ball pulses and the head bobs
 *   (only the eye slide at size ≤ 18).
 * - `done`: happy eyes, a pop and a mint antenna ball, then back to idle after 1200 ms and
 *   `onDoneSettled`. With motion off the happy eyes show at once and stay.
 */
export function AiMark({
  size = 20,
  state = "idle",
  decorative,
  onDoneSettled,
}: {
  size?: number;
  state?: AiMarkState;
  decorative?: boolean;
  onDoneSettled?: () => void;
}) {
  const c = useColors();
  const motion = useMotionEnabled();
  // useId() can contain ":" or "«»", which break `url(#…)` references on web.
  const gradId = `ai-mark-grad-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const small = size <= 18;
  const eyeCy = small ? 24 : 23;

  const slide = useSharedValue(0);
  const blink = useSharedValue(1);
  const ball = useSharedValue(1);
  const bob = useSharedValue(0);
  const pop = useSharedValue(1);
  const eyesOpacity = useSharedValue(1);
  const checkOpacity = useSharedValue(0);
  const [settled, setSettled] = useState(false);
  // A new state (or motion/size) starts unsettled; reset during render, not in the effect.
  const runKey = `${state}|${motion}|${size}`;
  const [prevRunKey, setPrevRunKey] = useState(runKey);
  if (prevRunKey !== runKey) {
    setPrevRunKey(runKey);
    setSettled(false);
  }
  const settledCb = useRef(onDoneSettled);
  useEffect(() => {
    settledCb.current = onDoneSettled;
  }, [onDoneSettled]);

  useEffect(() => {
    const all = [slide, blink, ball, bob, pop, eyesOpacity, checkOpacity];
    all.forEach((v) => cancelAnimation(v));
    slide.value = 0;
    blink.value = 1;
    ball.value = 1;
    bob.value = 0;
    pop.value = 1;
    eyesOpacity.value = 1;
    checkOpacity.value = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (!motion) {
      if (state === "done") timers.push(setTimeout(() => settledCb.current?.(), 0));
    } else if (state === "idle") {
      if (size >= 28) {
        const half = AI_MARK_MOTION.blink / 2;
        blink.value = withRepeat(
          withSequence(
            withDelay(AI_MARK_MOTION.blinkEvery - AI_MARK_MOTION.blink, withTiming(0.1, { duration: half, easing: easings.in })),
            withTiming(1, { duration: half, easing: easings.out }),
          ),
          -1,
        );
      }
    } else if (state === "thinking") {
      slide.value = -3;
      slide.value = withRepeat(withTiming(3, { duration: AI_MARK_MOTION.eyeSlide, easing: easings.inOut }), -1, true);
      if (!small) {
        const half = AI_MARK_MOTION.antennaPulse / 2;
        ball.value = withRepeat(
          withSequence(withTiming(0.35, { duration: half, easing: easings.inOut }), withTiming(1, { duration: half, easing: easings.inOut })),
          -1,
        );
        bob.value = withRepeat(withTiming(-1.5, { duration: AI_MARK_MOTION.headBob, easing: easings.inOut }), -1, true);
      }
    } else {
      eyesOpacity.value = withTiming(0, { duration: AI_MARK_MOTION.doneFade });
      checkOpacity.value = withTiming(1, { duration: AI_MARK_MOTION.doneFade });
      pop.value = withSequence(withSpring(1.12, springs.pop), withSpring(1, springs.pop));
      timers.push(
        setTimeout(() => {
          eyesOpacity.value = withTiming(1, { duration: AI_MARK_MOTION.settleFade });
          checkOpacity.value = withTiming(0, { duration: AI_MARK_MOTION.settleFade });
          timers.push(
            setTimeout(() => {
              setSettled(true);
              settledCb.current?.();
            }, AI_MARK_MOTION.settleFade),
          );
        }, AI_MARK_MOTION.doneHold),
      );
    }
    return () => {
      timers.forEach(clearTimeout);
      all.forEach((v) => cancelAnimation(v));
    };
  }, [state, motion, size, small, slide, blink, ball, bob, pop, eyesOpacity, checkOpacity]);

  const bodyProps = useAnimatedProps(() => {
    const s = pop.value;
    return scaleTranslate(s, s, 24 * (1 - s), 24 * (1 - s) + bob.value);
  });
  const eyeProps = useAnimatedProps(() => scaleTranslate(1, blink.value, slide.value, eyeCy * (1 - blink.value)));
  const ballProps = useAnimatedProps(() => ({ opacity: ball.value }));
  const eyesGroupProps = useAnimatedProps(() => ({ opacity: eyesOpacity.value }));
  const checkGroupProps = useAnimatedProps(() => ({ opacity: checkOpacity.value }));

  const done = state === "done";
  // Motion off: the happy eyes replace the eyes outright. Motion on: both render and cross-fade.
  const showEyes = !done || motion;
  const showCheck = done && !settled;
  const ballFill = done && !settled ? AI_MARK_COLORS.doneBall : AI_MARK_COLORS.ball;

  const a11y = decorative
    ? ({ accessible: false, importantForAccessibility: "no-hide-descendants", "aria-hidden": true } as const)
    : ({
        accessible: true,
        accessibilityRole: state === "thinking" ? "progressbar" : "image",
        accessibilityLabel: state === "thinking" ? "Thinking" : done ? "Done" : "AI",
      } as const);

  const eye = (x: number) =>
    small ? (
      <AnimatedRect key={x} animatedProps={eyeProps} testID="ai-mark-eye" x={x} y="18" width="7" height="12" rx="3.5" fill={AI_MARK_COLORS.eye} />
    ) : (
      <AnimatedRect key={x} animatedProps={eyeProps} testID="ai-mark-eye" x={x} y="19" width="5" height="8" rx="2.5" fill={AI_MARK_COLORS.eye} />
    );

  return (
    <View testID="ai-mark" style={{ width: size, height: size }} {...a11y}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.aiFrom} />
            <Stop offset="1" stopColor={c.aiTo} />
          </LinearGradient>
        </Defs>
        <G testID={`ai-mark-${state}`} />
        <AnimatedG animatedProps={bodyProps}>
          {small ? (
            <>
              <Rect testID="ai-mark-head" x="3" y="7" width="42" height="34" rx="12" fill={`url(#${gradId})`} />
              <Rect testID="ai-mark-visor" x="8" y="14" width="32" height="20" rx="10" fill={AI_MARK_COLORS.visor} />
            </>
          ) : (
            <>
              <G testID="ai-mark-antenna">
                <Path d="M24 9 V4" stroke={c.aiTo} strokeWidth="3" strokeLinecap="round" />
                <AnimatedG animatedProps={ballProps}>
                  <Circle testID="ai-mark-antenna-ball" cx="24" cy="3.5" r="3" fill={ballFill} />
                </AnimatedG>
              </G>
              <Rect testID="ai-mark-lip" x="6" y="11" width="36" height="28" rx="12" fill={AI_MARK_COLORS.lip} />
              <Rect testID="ai-mark-head" x="6" y="9" width="36" height="28" rx="12" fill={`url(#${gradId})`} />
              <Rect testID="ai-mark-visor" x="11" y="15" width="26" height="16" rx="8" fill={AI_MARK_COLORS.visor} />
            </>
          )}
          {showEyes ? (
            <AnimatedG animatedProps={eyesGroupProps}>{small ? [eye(14), eye(27)] : [eye(16), eye(27)]}</AnimatedG>
          ) : null}
          {showCheck ? (
            <AnimatedG animatedProps={checkGroupProps}>
              <Path
                testID="ai-mark-check"
                d={small ? "M14 28 q3.5 -5 7 0 M27 28 q3.5 -5 7 0" : "M15.5 25 q3 -4 6 0 M26.5 25 q3 -4 6 0"}
                stroke={AI_MARK_COLORS.eye}
                strokeWidth={small ? "3" : "2.5"}
                strokeLinecap="round"
                fill="none"
              />
            </AnimatedG>
          ) : null}
        </AnimatedG>
      </Svg>
    </View>
  );
}
