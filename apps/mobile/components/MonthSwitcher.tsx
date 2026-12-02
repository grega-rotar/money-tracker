import { addMonths, formatMonth, monthOf } from "@money/core";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { easings, haptics, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import { BottomSheet } from "./BottomSheet";
import { PressableScale } from "./motion";
import { IconButton } from "./ui";

function shortMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, 1)));
}

/**
 * ‹ November 2026 › — chevrons step a month, tapping the month opens a 12-month grid.
 * M9: the label slides 12 dp in the direction of travel and fades in.
 */
export function MonthSwitcher({ month, onChange, compact }: { month: string; onChange: (m: string) => void; compact?: boolean }) {
  const c = useColors();
  const motion = useMotionEnabled();
  const [picking, setPicking] = useState(false);
  const prev = useRef(month);
  const t = useSharedValue(1);
  const dir = useSharedValue(0);
  useEffect(() => {
    if (prev.current === month) return;
    dir.value = month > prev.current ? 1 : -1;
    prev.current = month;
    if (!motion) return;
    t.value = 0;
    t.value = withTiming(1, { duration: 180, easing: easings.out });
  }, [month, motion, t, dir]);
  const label = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateX: (1 - t.value) * 12 * dir.value }] }));
  const go = (m: string) => {
    haptics.selection();
    onChange(m);
  };
  const thisYear = Number(monthOf().slice(0, 4));
  return (
    <View style={styles.row}>
      <IconButton icon="chevron-back" accessibilityLabel="Previous month" onPress={() => go(addMonths(month, -1))} variant="plain" />
      <Animated.View style={[styles.monthButton, motion ? label : null]}>
        <Text
          accessibilityRole="header"
          accessibilityHint="Pick a month"
          onPress={() => setPicking(true)}
          numberOfLines={1}
          style={[compact ? type.headline : type.title2, styles.monthText, { color: c.text }]}
        >
          {formatMonth(month)}
        </Text>
      </Animated.View>
      <IconButton icon="chevron-forward" accessibilityLabel="Next month" onPress={() => go(addMonths(month, 1))} variant="plain" />
      <BottomSheet visible={picking} onClose={() => setPicking(false)} title="Pick a month">
        {[thisYear, thisYear - 1].map((year) => (
          <View key={year} style={{ gap: 8 }}>
            <Text style={[type.overline, { color: c.muted }]}>{year}</Text>
            <View style={styles.grid}>
              {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((m) => {
                const selected = m === month;
                return (
                  <PressableScale
                    key={m}
                    accessibilityRole="radio"
                    accessibilityLabel={formatMonth(m)}
                    accessibilityState={{ checked: selected, selected }}
                    onPress={() => {
                      setPicking(false);
                      if (m !== month) go(m);
                    }}
                    scaleTo={0.95}
                    style={[styles.cell, { backgroundColor: selected ? c.primary : c.surface2 }]}
                  >
                    <Text style={[type.callout, { color: selected ? c.onPrimary : c.text, fontWeight: selected ? "700" : "500" }]}>
                      {shortMonth(m)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ))}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  monthButton: { flexShrink: 1, minHeight: 44, justifyContent: "center" },
  monthText: { textAlign: "center", paddingHorizontal: 8, paddingVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { width: "23%", flexGrow: 1, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
