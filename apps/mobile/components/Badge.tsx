import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type ViewStyle } from "react-native";
import type { IoniconName } from "../lib/category-style";
import { palette, useColors, type Colors } from "../lib/theme";
import { radius, type } from "../lib/tokens";

export const BADGE_TONES = ["neutral", "income", "warning", "danger", "ai", "primary", "gold"] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

/** Foreground and background per tone (PRD §8.6 Badge table). */
export function toneColors(tone: BadgeTone, c: Colors): { bg: string; fg: string } {
  const dark = c === palette.dark;
  switch (tone) {
    case "income":
      return { bg: c.incomeSoft, fg: dark ? c.income : c.incomeText };
    case "warning":
      return { bg: c.warningSoft, fg: c.warning };
    case "danger":
      return { bg: c.dangerSoft, fg: c.danger };
    case "ai":
      return { bg: c.aiSoft, fg: c.ai };
    case "primary":
      return { bg: c.primarySoft, fg: dark ? c.primaryText : c.primaryLip };
    case "gold":
      return { bg: c.gold, fg: c.onGold };
    case "neutral":
      return { bg: c.surface2, fg: c.muted };
    default: {
      // A tone added to BADGE_TONES without its colour pair fails here (and in theme.test.ts).
      const missing: never = tone;
      throw new Error(`Badge tone without colours: ${String(missing)}`);
    }
  }
}

// On web the badge box also carries its text colour, so the computed `color` of a tagged badge
// (e.g. `budget-health`) is the colour actually drawn, not the inherited page colour (UI-016).

/** A leading Ionicon or custom `art` (e.g. `<AiMark size={14} decorative />`), never both. */
type BadgeLead = { icon?: IoniconName; art?: never } | { art?: ReactNode; icon?: never };

export function Badge({ label, tone = "neutral", icon, art, testID }: { label: string; tone?: BadgeTone; testID?: string } & BadgeLead) {
  const c = useColors();
  const { bg, fg } = toneColors(tone, c);
  return (
    <View testID={testID} style={[styles.badge, { backgroundColor: bg }, Platform.OS === "web" ? ({ color: fg } as ViewStyle) : null]}>
      {art ?? (icon ? <Ionicons name={icon} size={12} color={fg} /> : null)}
      <Text numberOfLines={1} maxFontSizeMultiplier={type.badge.maxFontSizeMultiplier} style={[type.badge, { color: fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 24, paddingHorizontal: 8, borderRadius: radius.xs, alignSelf: "flex-start" },
});
