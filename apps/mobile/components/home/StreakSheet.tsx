import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";
import type { Streak } from "../../lib/types";
import { BottomSheet } from "../BottomSheet";

const part = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/** "2026-11-14" → "Sat". */
const weekday = (iso: string) => part(iso, { weekday: "short" });
/** "2026-11-14" → "Sat 14 Nov". */
const dayLabel = (iso: string) => `${weekday(iso)} ${part(iso, { day: "numeric" })} ${part(iso, { month: "short" })}`;

export function streakCopy({ current, todayLogged }: Pick<Streak, "current" | "todayLogged">): string {
  if (current === 0) return "Log a transaction today to start a streak.";
  return todayLogged ? `${current}-day streak. Log one transaction a day to keep it going.` : `Log something today to keep your ${current}-day streak.`;
}

/** `Your streak`: the copy and the last 7 days as circles (PRD playful redesign §8.6). */
export function StreakSheet({ visible, onClose, streak }: { visible: boolean; onClose: () => void; streak: Streak }) {
  const c = useColors();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Your streak" testID="streak-sheet">
      <Text style={[type.body, { color: c.text }]} maxFontSizeMultiplier={type.body.maxFontSizeMultiplier}>
        {streakCopy(streak)}
      </Text>
      <View style={styles.week}>
        {streak.days.map((d) => {
          const today = d.date === streak.today;
          const pending = today && !d.logged;
          return (
            <View key={d.date} style={styles.day}>
              <View
                testID={today ? "streak-day-today" : "streak-day"}
                accessible
                accessibilityLabel={`${dayLabel(d.date)}, ${d.logged ? "logged" : "not logged"}`}
                style={[
                  styles.circle,
                  d.logged
                    ? { backgroundColor: c.gold }
                    : { backgroundColor: c.surface2, borderWidth: 2, borderColor: pending ? c.primary : c.outlineStrong, borderStyle: pending ? "dashed" : "solid" },
                ]}
              >
                {d.logged ? <Ionicons testID="streak-check" name="checkmark" size={18} color={c.onGold} /> : null}
              </View>
              <Text
                importantForAccessibility="no"
                accessibilityElementsHidden
                style={[type.caption, { color: c.muted }]}
                maxFontSizeMultiplier={type.caption.maxFontSizeMultiplier}
              >
                {weekday(d.date)}
              </Text>
            </View>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 },
  day: { alignItems: "center", gap: 6 },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
