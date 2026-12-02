import { budgetHealth, healthSummary, monthPace, sortByHealth, today as todayIso, type BudgetHealth, type HealthTone } from "@money/core";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { durations, easings, useMotionEnabled } from "../../lib/motion";
import { useColors, type Colors } from "../../lib/theme";
import { space, type } from "../../lib/tokens";
import { Card } from "../ui";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 120;
const R = 53;
const STROKE = 14;
export const RING_CIRCUMFERENCE = 2 * Math.PI * R;
const MAX_ROWS = 3;

export interface HealthRingItem {
  categoryId: string;
  name: string;
  spent: number;
  budget: number;
}

/** The health mapping (PRD §8.6): dot / ring colour, word and word colour. */
export function healthStyle(health: BudgetHealth, c: Colors): { fill: string; word: string; wordColor: string } {
  if (health === "over") return { fill: c.fillOver, word: "Over", wordColor: c.danger };
  if (health === "watch") return { fill: c.fillWatch, word: "Watch", wordColor: c.warning };
  return { fill: c.fillOk, word: "On track", wordColor: c.income };
}

const TONE_FILL: Record<HealthTone, keyof Colors> = { mint: "fillOk", gold: "fillWatch", coral: "fillOver" };

/**
 * Home's budget health card (PRD playful redesign UI-008, §8.6 HealthRing): a ring showing
 * `onTrack of total` budgets on pace, coloured by `healthSummary`'s tone, and a side list of
 * up to 3 budgets in `sortByHealth` order. Health uses `budgetHealth` against the month's
 * pace; this is on purpose a different rule from the Budgets bar's API `status`.
 */
export function HealthRing({
  items,
  month,
  today = todayIso(),
  onPress,
}: {
  items: HealthRingItem[];
  month: string;
  /** "YYYY-MM-DD"; past months use the full month. */
  today?: string;
  onPress: () => void;
}) {
  const c = useColors();
  const motion = useMotionEnabled();
  const pace = monthPace(month, today);
  const inputs = items.map((i) => ({ ...i, ...pace }));
  const { onTrack, total, tone } = healthSummary(inputs);
  const sorted = sortByHealth(inputs);
  const rows = sorted.slice(0, MAX_ROWS);
  const more = total - rows.length;
  const target = total ? RING_CIRCUMFERENCE * (1 - onTrack / total) : RING_CIRCUMFERENCE;

  // Motion off: the final value at first render. Motion on: fill from empty over `durations.ring`.
  const offset = useSharedValue(motion ? RING_CIRCUMFERENCE : target);
  useEffect(() => {
    offset.value = motion ? withTiming(target, { duration: durations.ring, easing: easings.out }) : target;
  }, [motion, target, offset]);
  const fillProps = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  const label = `${onTrack} of ${total} budgets on track`;

  return (
    <Card testID="health-ring" accessibilityLabel={label} onPress={onPress} style={styles.card}>
      <View style={styles.ring} accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
        {/* Rotated so the arc starts at 12 o'clock (an SVG `origin` prop warns on web). */}
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={styles.svg}>
          <Circle testID="health-ring-track" cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={c.primarySoft} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            testID="health-ring-fill"
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={c[TONE_FILL[tone]]}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
            animatedProps={fillProps}
          />
        </Svg>
        <View style={styles.centre}>
          <Text testID="health-ring-count" style={[styles.count, { color: c.text }]} maxFontSizeMultiplier={type.display.maxFontSizeMultiplier} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {`${onTrack} of ${total}`}
          </Text>
          <Text style={[type.caption, styles.caption, { color: c.muted }]} maxFontSizeMultiplier={1.2} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
            budgets on track
          </Text>
        </View>
      </View>
      <View style={styles.list} accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
        {rows.map((row) => {
          const h = healthStyle(budgetHealth(row), c);
          return (
            <View key={row.categoryId} testID="health-row" style={styles.row}>
              <View testID="health-row-dot" style={[styles.dot, { backgroundColor: h.fill }]} />
              <View style={styles.rowText}>
                <Text testID="health-row-name" style={[type.callout, { color: c.text }]} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={type.callout.maxFontSizeMultiplier}>
                  {row.name}
                </Text>
                <Text testID="health-row-word" style={[type.caption, { color: h.wordColor }]} maxFontSizeMultiplier={type.caption.maxFontSizeMultiplier}>
                  {h.word}
                </Text>
              </View>
            </View>
          );
        })}
        {more > 0 ? (
          <Text testID="health-more" style={[type.caption, { color: c.primaryText }]} maxFontSizeMultiplier={type.caption.maxFontSizeMultiplier}>
            {`+${more} more`}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.lg, minHeight: 120 },
  ring: { width: SIZE, height: SIZE },
  svg: { transform: [{ rotate: "-90deg" }] },
  centre: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  count: { ...type.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.3 },
  caption: { textAlign: "center" },
  list: { flex: 1, minWidth: 0, gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rowText: { flex: 1, minWidth: 0 },
});
