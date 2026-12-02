import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import type { IoniconName } from "../lib/category-style";
import { useColors, type Colors } from "../lib/theme";
import { radius, type } from "../lib/tokens";

export type BadgeTone = "neutral" | "income" | "warning" | "danger" | "ai" | "primary";

export function toneColors(tone: BadgeTone, c: Colors): { bg: string; fg: string } {
  switch (tone) {
    case "income":
      return { bg: c.incomeSoft, fg: c.incomeText };
    case "warning":
      return { bg: c.warningSoft, fg: c.warning };
    case "danger":
      return { bg: c.dangerSoft, fg: c.danger };
    case "ai":
      return { bg: c.aiSoft, fg: c.ai };
    case "primary":
      return { bg: c.primarySoft, fg: c.primary };
    default:
      return { bg: c.surface2, fg: c.muted };
  }
}

export function Badge({ label, tone = "neutral", icon, testID }: { label: string; tone?: BadgeTone; icon?: IoniconName; testID?: string }) {
  const c = useColors();
  const { bg, fg } = toneColors(tone, c);
  return (
    <View testID={testID} style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={fg} /> : null}
      <Text numberOfLines={1} style={[type.caption, { color: fg, fontWeight: "600" }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 22, paddingHorizontal: 8, borderRadius: radius.sm, alignSelf: "flex-start" },
});
