import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** Spacing scale (dp). Screen gutter is `lg`, vertical rhythm between sections `xxl`. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, x3: 32, x4: 40 } as const;

/** PRD §8.4: xs badges, sm small buttons and icon tiles, md buttons and inputs, lg cards, xl sheets. */
export const radius = { xs: 8, sm: 12, md: 16, lg: 20, xl: 28, pill: 999 } as const;

/** Lip depths (dp) under chunky pressables (PRD §8.4). */
export const lip = { button: 4, buttonSm: 3, icon: 3, fab: 5, card: 4, hero: 6 } as const;

const tabular: TextStyle["fontVariant"] = ["tabular-nums"];

export type NunitoFamily = "Nunito_500Medium" | "Nunito_700Bold" | "Nunito_800ExtraBold" | "Nunito_900Black";

/** Nunito families as loaded by `useFonts` in `app/_layout.tsx`. */
export const fonts = {
  medium: "Nunito_500Medium",
  bold: "Nunito_700Bold",
  extraBold: "Nunito_800ExtraBold",
  black: "Nunito_900Black",
} as const satisfies Record<string, NunitoFamily>;

// Web: name the system stack after Nunito so text falls back to the system font, not the
// browser's serif default, when the fonts have not loaded (PRD FR-2).
const SYSTEM_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const family = (f: NunitoFamily): string => (Platform.OS === "web" ? `${f}, ${SYSTEM_STACK}` : f);

/**
 * Text style plus the `maxFontSizeMultiplier` a Text using it should set. Custom families
 * carry their weight in the name, so there is no `fontWeight` key (Android ignores it).
 */
export type TypeStyle = TextStyle & { fontFamily: string; maxFontSizeMultiplier: number };

/** Type scale (PRD §8.3). Every money amount is tabular so digits don't jitter. */
export const type = {
  display: { fontSize: 44, lineHeight: 50, fontFamily: family(fonts.black), letterSpacing: -0.5, fontVariant: tabular, maxFontSizeMultiplier: 1.3 },
  displaySm: { fontSize: 32, lineHeight: 38, fontFamily: family(fonts.black), letterSpacing: -0.3, fontVariant: tabular, maxFontSizeMultiplier: 1.3 },
  title1: { fontSize: 28, lineHeight: 34, fontFamily: family(fonts.extraBold), letterSpacing: -0.3, maxFontSizeMultiplier: 1.6 },
  title2: { fontSize: 22, lineHeight: 28, fontFamily: family(fonts.extraBold), letterSpacing: -0.2, maxFontSizeMultiplier: 1.6 },
  headline: { fontSize: 17, lineHeight: 22, fontFamily: family(fonts.extraBold), letterSpacing: 0, maxFontSizeMultiplier: 1.6 },
  body: { fontSize: 16, lineHeight: 24, fontFamily: family(fonts.medium), letterSpacing: 0, maxFontSizeMultiplier: 1.6 },
  callout: { fontSize: 15, lineHeight: 20, fontFamily: family(fonts.bold), letterSpacing: 0, maxFontSizeMultiplier: 1.6 },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: family(fonts.bold), letterSpacing: 0, maxFontSizeMultiplier: 1.6 },
  overline: { fontSize: 12, lineHeight: 16, fontFamily: family(fonts.extraBold), letterSpacing: 0.8, textTransform: "uppercase", maxFontSizeMultiplier: 1.6 },
  button: { fontSize: 17, lineHeight: 22, fontFamily: family(fonts.extraBold), letterSpacing: 0.2, maxFontSizeMultiplier: 1.6 },
  buttonSm: { fontSize: 14, lineHeight: 18, fontFamily: family(fonts.extraBold), letterSpacing: 0.2, maxFontSizeMultiplier: 1.6 },
  tabLabel: { fontSize: 11, lineHeight: 14, fontFamily: family(fonts.bold), letterSpacing: 0.2, maxFontSizeMultiplier: 1.3 },
  amountInput: { fontSize: 44, lineHeight: 52, fontFamily: family(fonts.black), letterSpacing: -0.5, fontVariant: tabular, maxFontSizeMultiplier: 1.3 },
  badge: { fontSize: 12, lineHeight: 16, fontFamily: family(fonts.extraBold), letterSpacing: 0.4, textTransform: "uppercase", maxFontSizeMultiplier: 1.2 },
} satisfies Record<string, TypeStyle>;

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
    shadowColor: "rgb(16,24,40)",
    shadowOffset: { width: 0, height: spec.y },
    shadowOpacity: Number(spec.color.split(",")[3]!.replace(")", "")) * 1.2,
    shadowRadius: spec.blur / 2,
    elevation: spec.elev,
  };
}

/** Minimum touch target (dp). */
export const HIT = 48;
