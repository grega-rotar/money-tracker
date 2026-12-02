import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** Spacing scale (dp). Screen gutter is `lg`, vertical rhythm between sections `xxl`. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, x3: 32, x4: 40 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

const tabular: TextStyle["fontVariant"] = ["tabular-nums"];

/** Type scale. System font; every money amount is tabular so digits don't jitter. */
export const type = {
  display: { fontSize: 44, lineHeight: 50, fontWeight: "700", letterSpacing: -1, fontVariant: tabular },
  displaySm: { fontSize: 32, lineHeight: 38, fontWeight: "700", letterSpacing: -0.5, fontVariant: tabular },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -0.3 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: "700", letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: "500" },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase" },
} satisfies Record<string, TextStyle>;

export const tabularNums = { fontVariant: tabular } satisfies TextStyle;

export type ElevationLevel = 0 | 1 | 2 | 3 | "fab";

/** Light-mode shadows. Dark mode separates layers by surface lightness instead. */
export function elevation(level: ElevationLevel, scheme: "light" | "dark"): ViewStyle {
  if (level === 0 || scheme === "dark") return {};
  const spec = {
    1: { y: 1, blur: 2, color: "rgba(16,24,40,0.06)", elev: 1 },
    2: { y: 4, blur: 12, color: "rgba(16,24,40,0.08)", elev: 3 },
    3: { y: -8, blur: 24, color: "rgba(16,24,40,0.12)", elev: 8 },
    fab: { y: 6, blur: 16, color: "rgba(79,70,229,0.35)", elev: 6 },
  }[level];
  if (Platform.OS === "web") return { boxShadow: `0px ${spec.y}px ${spec.blur}px ${spec.color}` } as ViewStyle;
  return {
    shadowColor: "#101828",
    shadowOffset: { width: 0, height: spec.y },
    shadowOpacity: Number(spec.color.split(",")[3]!.replace(")", "")) * 1.2,
    shadowRadius: spec.blur / 2,
    elevation: spec.elev,
  };
}

/** Minimum touch target (dp). */
export const HIT = 48;
