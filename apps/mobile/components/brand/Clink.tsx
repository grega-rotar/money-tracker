import { useEffect, useId } from "react";
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import { easings, springs, useMotionEnabled } from "../../lib/motion";
import { palette, useScheme } from "../../lib/theme";
import { fonts } from "../../lib/tokens";
import { scaleTranslate } from "./AiMark";

export type ClinkMood = "idle" | "cheer" | "sleepy" | "oops" | "worried";

/** Illustration constants inside the mascot (PRD §8.9). */
export const CLINK_COLORS = {
  shadow: "#0B1020",
  lip: "#D99100",
  gradFrom: "#FFE27A",
  gradMid: "#FFC21A",
  gradTo: "#F0A500",
  white: "#FFFFFF",
  gold: "#FFC21A",
  sweat: "#7CC4FA",
} as const;

/** Motion timings in ms (PRD §8.9). */
export const CLINK_MOTION = {
  breathe: 2400,
  blinkEvery: 5000,
  blink: 120,
  zRise: 1800,
  shiverStep: 30,
} as const;

const AnimatedG = Animated.createAnimatedComponent(G);
const W = 7;

/**
 * Clink, the coin mascot (PRD playful redesign §8.9): a flat-3D gold coin with a face.
 * Always decorative. Moods: idle (breathes and blinks), cheer (jumps), sleepy (a rising
 * "z"), oops (one wobble) and worried (one shiver). Static under reduced motion.
 */
export function Clink({ mood, size = 160 }: { mood: ClinkMood; size?: number }) {
  const scheme = useScheme();
  const K = palette[scheme].clinkInk;
  const motion = useMotionEnabled();
  // useId() can contain ":" or "«»", which break `url(#…)` references on web.
  const gradId = `clink-grad-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  const breathe = useSharedValue(1);
  const blink = useSharedValue(1);
  const jump = useSharedValue(0);
  const rotate = useSharedValue(0);
  const shiver = useSharedValue(0);
  const z = useSharedValue(0);

  useEffect(() => {
    const all = [breathe, blink, jump, rotate, shiver, z];
    all.forEach((v) => cancelAnimation(v));
    breathe.value = 1;
    blink.value = 1;
    jump.value = 0;
    rotate.value = 0;
    shiver.value = 0;
    z.value = 0;
    if (!motion) return;
    if (mood === "idle") {
      breathe.value = withRepeat(withTiming(1.03, { duration: CLINK_MOTION.breathe, easing: easings.inOut }), -1, true);
      const half = CLINK_MOTION.blink / 2;
      blink.value = withRepeat(
        withSequence(
          withDelay(CLINK_MOTION.blinkEvery - CLINK_MOTION.blink, withTiming(0.1, { duration: half, easing: easings.in })),
          withTiming(1, { duration: half, easing: easings.out }),
        ),
        -1,
      );
    } else if (mood === "sleepy") {
      z.value = withRepeat(withTiming(1, { duration: CLINK_MOTION.zRise, easing: easings.out }), -1, false);
    } else if (mood === "cheer") {
      jump.value = withSequence(withTiming(-24, { duration: 180, easing: easings.out }), withSpring(0, springs.bounce));
      const t = (to: number) => withTiming(to, { duration: 120, easing: easings.inOut });
      rotate.value = withSequence(t(-6), t(6), t(0), t(-6), t(6), t(0));
    } else if (mood === "oops") {
      rotate.value = withSequence(withTiming(-10, { duration: 120 }), withTiming(10, { duration: 200 }), withSpring(0, springs.release));
    } else {
      const step = (to: number) => withTiming(to, { duration: CLINK_MOTION.shiverStep });
      shiver.value = withSequence(...[0, 1, 2, 3].flatMap(() => [step(2), step(-2)]), step(0));
    }
    return () => all.forEach((v) => cancelAnimation(v));
  }, [mood, motion, breathe, blink, jump, rotate, shiver, z]);

  const k = size / 240;
  const bodyStyle = useAnimatedStyle(() => ({
    transformOrigin: "50% 100%",
    transform: [{ translateX: shiver.value * k }, { translateY: jump.value * k }, { rotate: `${rotate.value}deg` }, { scaleY: breathe.value }],
  }));
  // Eyes blink around their centre line (y 111).
  const eyeProps = useAnimatedProps(() => scaleTranslate(1, blink.value, 0, 111 * (1 - blink.value)));
  const zProps = useAnimatedProps(() => ({ ...scaleTranslate(1, 1, 0, -20 * z.value), opacity: 1 - z.value }));

  const roundEyes = (
    <AnimatedG animatedProps={eyeProps}>
      <Rect testID="clink-eye" x="88" y="98" width="18" height="26" rx="9" fill={K} />
      <Rect testID="clink-eye" x="134" y="98" width="18" height="26" rx="9" fill={K} />
      <Circle testID="clink-catchlight" cx="100" cy="105" r="3.5" fill={CLINK_COLORS.white} />
      <Circle testID="clink-catchlight" cx="146" cy="105" r="3.5" fill={CLINK_COLORS.white} />
    </AnimatedG>
  );
  const ink = { stroke: K, strokeWidth: W, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;

  let face;
  if (mood === "idle") {
    face = (
      <>
        {roundEyes}
        <Path testID="clink-mouth-smile" d="M104 146 Q120 160 136 146" {...ink} />
      </>
    );
  } else if (mood === "cheer") {
    face = (
      <>
        <G testID="clink-eyes-arc">
          <Path testID="clink-feature" d="M86 112 Q97 96 108 112" {...ink} />
          <Path testID="clink-feature" d="M132 112 Q143 96 154 112" {...ink} />
        </G>
        <Path testID="clink-mouth" d="M100 140 H140 Q140 168 120 168 Q100 168 100 140 Z" fill={K} />
        {[
          [40, 60],
          [200, 56],
          [214, 110],
        ].map(([cx, cy]) => (
          <Circle key={cx} testID="clink-dot" cx={cx} cy={cy} r="4" fill={CLINK_COLORS.gold} stroke={K} strokeWidth="2" />
        ))}
      </>
    );
  } else if (mood === "sleepy") {
    face = (
      <>
        <G testID="clink-eyes-line">
          <Path testID="clink-feature" d="M88 120 H104" {...ink} />
          <Path testID="clink-feature" d="M136 120 H152" {...ink} />
        </G>
        <Circle testID="clink-mouth" cx="120" cy="152" r="4" fill={K} />
        <AnimatedG animatedProps={zProps}>
          <SvgText testID="clink-z" x="178" y="64" fontFamily={fonts.black} fontSize="20" fill={K}>
            z
          </SvgText>
        </AnimatedG>
      </>
    );
  } else if (mood === "oops") {
    // The crosses are open lines: the K fill has no area and draws nothing.
    face = (
      <>
        <G testID="clink-eyes-x">
          <Path testID="clink-feature" d="M89 112 L103 126 M103 112 L89 126" {...ink} fill={K} />
          <Path testID="clink-feature" d="M137 112 L151 126 M151 112 L137 126" {...ink} fill={K} />
        </G>
        <Ellipse testID="clink-mouth" cx="120" cy="154" rx="8" ry="10" fill={K} />
      </>
    );
  } else {
    face = (
      <>
        {roundEyes}
        <G testID="clink-brows">
          <Path testID="clink-feature" d="M86 100 L104 94" {...ink} />
          <Path testID="clink-feature" d="M154 100 L136 94" {...ink} />
        </G>
        <Path testID="clink-mouth" d="M106 154 Q113 148 120 154 Q127 160 134 154" {...ink} />
        <Path testID="clink-sweat" d="M172 80 q6 10 0 14 q-6 -4 0 -14 Z" fill={CLINK_COLORS.sweat} />
      </>
    );
  }

  return (
    <Animated.View
      testID={`clink-${mood}`}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      pointerEvents="none"
      style={[{ width: size, height: size }, motion ? bodyStyle : null]}
    >
      <Svg width={size} height={size} viewBox="0 0 240 240">
        <Defs>
          <RadialGradient id={gradId} cx="0.38" cy="0.3" r="0.85">
            <Stop offset="0" stopColor={CLINK_COLORS.gradFrom} />
            <Stop offset="0.6" stopColor={CLINK_COLORS.gradMid} />
            <Stop offset="1" stopColor={CLINK_COLORS.gradTo} />
          </RadialGradient>
        </Defs>
        {scheme === "light" ? (
          <Ellipse testID="clink-shadow" cx="120" cy="226" rx="70" ry="8" fill={CLINK_COLORS.shadow} opacity="0.08" />
        ) : null}
        <Circle testID="clink-lip" cx="120" cy="130" r="92" fill={CLINK_COLORS.lip} />
        <Circle testID="clink-body" cx="120" cy="120" r="92" fill={`url(#${gradId})`} />
        <Circle cx="120" cy="120" r="76" fill="none" stroke={CLINK_COLORS.white} strokeOpacity="0.35" strokeWidth="3" />
        <Path
          d="M64 84 A70 70 0 0 1 100 54"
          stroke={CLINK_COLORS.white}
          strokeOpacity="0.7"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
        {face}
      </Svg>
    </Animated.View>
  );
}
