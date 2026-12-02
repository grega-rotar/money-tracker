import { useColorScheme } from "react-native";
import { floating, radius, space, type } from "./tokens";

// PRD playful redesign §8.2. The light `text`, `income`, `danger` and `transfer` values
// are locked by unit tests (Jest renders in light mode). Do not change them.
// `lib/theme.test.ts` checks every value and the WCAG contrast pairs.
const light = {
  background: "#FFFDF7",
  surface: "#FFFFFF",
  surface2: "#F3F0FF",
  surface3: "#ECE8F8",
  /** Decorative only: card borders and card lips. */
  outline: "#E8E4F5",
  /** Control boundaries: TextField border, unselected Pill border, Switch off track. */
  outlineStrong: "#8F89B8",
  text: "#111418",
  muted: "#5E5A85",
  primary: "#5B3DF5",
  primaryLip: "#3F25C7",
  onPrimary: "#FFFFFF",
  /** Links, ghost buttons, active tab label. */
  primaryText: "#5B3DF5",
  primarySoft: "#E9E4FF",
  gold: "#FFC21A",
  goldLip: "#D9A000",
  onGold: "#3A2A00",
  goldText: "#8A5A00",
  goldSoft: "#FFF3CC",
  goldSoftLip: "#F2D98A",
  mint: "#12B886",
  mintLip: "#0B7A58",
  onMint: "#06281D",
  income: "#15803D",
  /** Income text on tinted fills (incomeSoft): 4.5:1 or better. */
  incomeText: "#146C34",
  incomeSoft: "#E3F8EF",
  danger: "#C62828",
  dangerSolid: "#C62828",
  onDanger: "#FFFFFF",
  dangerLip: "#8E1B1B",
  dangerOutline: "#F5C2C2",
  /** Graphic only (confetti). Never text. */
  coral: "#FF4D5E",
  dangerSoft: "#FDECEC",
  warning: "#8F5500",
  warningSoft: "#FFF4E0",
  fillOk: "#0B8F68",
  fillWatch: "#A87400",
  fillOver: "#E0283A",
  transfer: "#8A8F98",
  ai: "#A21CAF",
  aiSoft: "#FBEAFE",
  /** AiMark gradient and gradient border only. */
  aiFrom: "#C026D3",
  aiTo: "#5B3DF5",
  /** Disabled labels (exempt from the contrast guard, WCAG 1.4.3). */
  disabledText: "#8F89B8",
  /** Reserved; disabled chunky pressables render no lip. */
  disabledLip: "#D6D1EA",
  clinkInk: "#111418",
  overlay: "rgba(17,20,24,.45)",
  inverse: "#111418",
  onInverse: "#FFFDF7",
  toastAction: "#C4B5FD",
  toastSuccessIcon: "#12B886",
  toastDangerIcon: "#FF4D5E",
  skeletonHighlight: "rgba(255,255,255,0.65)",
  /** Native shadow colour for floating layers (light only). */
  shadow: "rgb(17,20,24)",
};

const dark: typeof light = {
  background: "#14122B",
  surface: "#1D1A3A",
  surface2: "#262250",
  surface3: "#2E2870",
  outline: "#3A3566",
  outlineStrong: "#8A84B8",
  text: "#FFFDF7",
  muted: "#B8B5D6",
  primary: "#6C4CF5",
  primaryLip: "#3F25C7",
  onPrimary: "#FFFFFF",
  primaryText: "#C4B5FD",
  primarySoft: "#2E2870",
  gold: "#FFC21A",
  goldLip: "#D9A000",
  onGold: "#3A2A00",
  goldText: "#FFC21A",
  goldSoft: "#3A2E12",
  goldSoftLip: "#5A4A1E",
  mint: "#2EE6A8",
  mintLip: "#0B7A58",
  onMint: "#06281D",
  income: "#2EE6A8",
  incomeText: "#2EE6A8",
  incomeSoft: "#163A33",
  danger: "#FF7A86",
  dangerSolid: "#C62828",
  onDanger: "#FFFFFF",
  dangerLip: "#8E1B1B",
  dangerOutline: "#5A2A33",
  coral: "#FF4D5E",
  dangerSoft: "#3A1A24",
  warning: "#FBBF24",
  warningSoft: "#3A2E12",
  fillOk: "#2EE6A8",
  fillWatch: "#FFC21A",
  fillOver: "#FF4D5E",
  transfer: "#8A8F98",
  ai: "#E879F9",
  aiSoft: "#2A1840",
  aiFrom: "#E879F9",
  aiTo: "#8B73FF",
  disabledText: "#6E6A99",
  disabledLip: "#2E2870",
  clinkInk: "#111418",
  overlay: "rgba(0,0,0,.6)",
  inverse: "#FFFDF7",
  onInverse: "#111418",
  toastAction: "#6C4CF5",
  toastSuccessIcon: "#146C34",
  toastDangerIcon: "#C62828",
  skeletonHighlight: "rgba(255,255,255,0.06)",
  shadow: "rgb(0,0,0)",
};

export type Colors = typeof light;
export type Scheme = "light" | "dark";

export const palette: Record<Scheme, Colors> = { light, dark };
/** Alias kept for existing call sites. */
export const palettes = palette;

export function useScheme(): Scheme {
  return useColorScheme() === "dark" ? "dark" : "light";
}

export function useColors(): Colors {
  return palettes[useScheme()];
}

/** Everything a component needs to style itself: colours plus the shared tokens. */
export function useTheme() {
  const scheme = useScheme();
  return {
    colors: palettes[scheme],
    scheme,
    space,
    radius,
    type,
    /** The shadow (light) or top border (dark) of a floating layer. */
    floating: () => floating(scheme, palettes[scheme].outline),
  };
}

/** `#RRGGBB` plus alpha (0–1) as an rgba() string. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Mixes `hex` toward white by `amount` (0–1). */
export function lighten(hex: string, amount: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return hex;
  const mix = (v: number) => Math.round(v + (255 - v) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
