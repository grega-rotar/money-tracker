import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { durations, easings, useMotionEnabled } from "../../lib/motion";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";
import { Heading } from "../ui";

/** Each line starts 135% of its line height below its mask (PRD §8.1, Armirana `lineUp`). */
export const RISE_FROM = 1.35;
/** Each further line starts this much later. */
export const RISE_STAGGER = 120;

function RiseLine({ text, index }: { text: string; index: number }) {
  const c = useColors();
  const y = useSharedValue(type.title1.lineHeight * RISE_FROM);
  useEffect(() => {
    y.value = withDelay(index * RISE_STAGGER, withTiming(0, { duration: durations.rise, easing: easings.rise }));
  }, [index, y]);
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View testID="rise-mask" style={styles.mask}>
      <Animated.Text testID="rise-line" maxFontSizeMultiplier={type.title1.maxFontSizeMultiplier} style={[type.title1, { color: c.text }, rise]}>
        {text}
      </Animated.Text>
    </View>
  );
}

/**
 * The auth heading (`title1`, a header for screen readers). With motion on, each line rises
 * out of a clipping mask over 1050 ms, the second 120 ms after the first. With motion off it
 * is a plain static `Heading` with the lines joined by spaces.
 */
export function RiseHeading({ lines }: { lines: string | readonly string[] }) {
  const motion = useMotionEnabled();
  const list = typeof lines === "string" ? [lines] : lines;
  const label = list.join(" ");
  if (!motion) return <Heading>{label}</Heading>;
  return (
    <View testID="rise-heading" accessible accessibilityRole="header" accessibilityLabel={label}>
      {list.map((line, i) => (
        <RiseLine key={i} text={line} index={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ mask: { overflow: "hidden" } });
