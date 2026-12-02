import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { useStreak } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { lip, radius, type } from "../../lib/tokens";
import { StreakCoin } from "../brand/StreakCoin";
import { Chunky } from "../Chunky";
import { StreakSheet } from "./StreakSheet";

function chipLabel(current: number, todayLogged: boolean): string {
  if (current === 0) return "Start a streak";
  return todayLogged ? `${current}-day streak` : `${current}-day streak, log something today to keep it`;
}

/**
 * The logging streak on Home's top bar (PRD playful redesign UI-007, §8.6 StreakChip).
 * Decorative: nothing is drawn while loading or after an error. Pressing it opens `Your streak`.
 */
export function StreakChip() {
  const c = useColors();
  const streak = useStreak();
  const [open, setOpen] = useState(false);
  if (!streak.data) return null;
  const { current, todayLogged } = streak.data;
  const lit = todayLogged;
  return (
    <>
      <Chunky
        testID="streak-chip"
        faceTestID="streak-chip-face"
        accessibilityRole="button"
        accessibilityLabel={chipLabel(current, todayLogged)}
        hitSlop={{ top: 5, bottom: 4 }}
        onPress={() => setOpen(true)}
        lipColor={lit ? c.goldLip : c.goldSoftLip}
        depth={lip.icon}
        radius={radius.pill}
        faceStyle={[styles.face, { backgroundColor: lit ? c.gold : c.goldSoft }]}
      >
        <StreakCoin variant={lit ? "solid" : "outline"} />
        <Text style={[styles.number, { color: lit ? c.onGold : c.goldText }]} maxFontSizeMultiplier={type.display.maxFontSizeMultiplier}>
          {current}
        </Text>
      </Chunky>
      <StreakSheet visible={open} onClose={() => setOpen(false)} streak={streak.data} />
    </>
  );
}

const styles = StyleSheet.create({
  face: { minHeight: 36, paddingHorizontal: 12, gap: 6, flexDirection: "row", alignItems: "center" },
  number: { ...type.display, fontSize: 18, lineHeight: 22, letterSpacing: 0 },
});
