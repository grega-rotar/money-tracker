import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMoney, formatSignedMoney } from "@money/core";
import { useEffect, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { easings, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
import { AnimatedAmount } from "./AnimatedAmount";

export interface Delta {
  /** "€140.00 more than October" */
  text: string;
  /** "up" = spent more (warning), "down" = spent less (income). */
  direction: "up" | "down";
}

/** "€140.00 more than October" from this and last month's spending, or null when equal. */
export function spendDelta(
  trend: { month: string; spent: number }[],
  month: string,
  currency: string,
): Delta | null {
  const i = trend.findIndex((t) => t.month === month);
  if (i < 1) return null;
  const now = trend[i]!.spent;
  const before = trend[i - 1]!;
  if (now === before.spent || before.spent === 0) return null;
  const [y, m] = before.month.split("-").map(Number);
  const name = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, 1)));
  const diff = Math.abs(now - before.spent);
  return now > before.spent
    ? { text: `${formatMoney(diff, currency)} more than ${name}`, direction: "up" }
    : { text: `${formatMoney(diff, currency)} less than ${name}`, direction: "down" };
}

function DeltaChip({ delta }: { delta: Delta }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const t = useSharedValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return;
    t.value = withDelay(450, withTiming(1, { duration: 180, easing: easings.out }));
  }, [motion, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.9 + 0.1 * t.value }] }));
  const up = delta.direction === "up";
  const fg = up ? c.warning : c.incomeText;
  return (
    <Animated.View style={[styles.chip, { backgroundColor: up ? c.warningSoft : c.incomeSoft }, motion ? style : null]}>
      <Ionicons name={up ? "arrow-up" : "arrow-down"} size={14} color={fg} />
      <Text style={[type.caption, { color: fg, fontWeight: "600" }]}>{delta.text}</Text>
    </Animated.View>
  );
}

/** A stat pill whose whole text is one Text node ("Income €2,500.00"). */
export function StatPill({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: c.surface2 }]}>
      <Text style={[type.callout, { color: color ?? c.text, fontWeight: "600" }, styles.tab]}>
        <Text style={{ color: c.muted, fontWeight: "500" }}>{`${label} `}</Text>
        {value}
      </Text>
    </View>
  );
}

/**
 * The hero block: one huge number per screen. Line 1 context, line 2 the amount (one
 * Text whose content is e.g. "Spent €1,200.30"), then an optional delta chip and pills.
 */
export function BalanceHeader({
  overline,
  label,
  value,
  currency,
  signed,
  suffix,
  color,
  delta,
  children,
  testID,
}: {
  overline: string;
  label?: string;
  value: number;
  currency: string;
  signed?: boolean;
  suffix?: string;
  color?: string;
  delta?: Delta | null;
  children?: ReactNode;
  /** On the hero text node (Home passes `home-spent`). */
  testID?: string;
}) {
  const c = useColors();
  const final = (label ? `${label} ` : "") + (signed ? formatSignedMoney(value, currency) : formatMoney(value, currency)) + (suffix ?? "");
  const hero = final.length > 16 ? type.displaySm : type.display;
  return (
    <View style={styles.wrap}>
      <Text style={[type.overline, { color: c.muted }]}>{overline}</Text>
      <Text
        testID={testID}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1.3}
        style={[hero, { color: color ?? c.text }]}
      >
        {label ? <Text style={[styles.label, { color: c.muted }]}>{`${label} `}</Text> : null}
        <AnimatedAmount value={value} currency={currency} signed={signed} style={hero} />
        {suffix ? <Text style={[styles.label, { color: color ?? c.muted }]}>{suffix}</Text> : null}
      </Text>
      {delta ? <DeltaChip delta={delta} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm, paddingVertical: space.sm },
  label: { fontSize: 20, lineHeight: 26, fontWeight: "600", letterSpacing: 0 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", height: 28, paddingHorizontal: 10, borderRadius: radius.pill },
  stat: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: "center" },
  tab: { fontVariant: ["tabular-nums"] },
});
