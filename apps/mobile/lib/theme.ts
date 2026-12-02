import { useColorScheme } from "react-native";
import { elevation, radius, space, type } from "./tokens";

// The light `text`, `income`, `danger` and `transfer` values are asserted by unit tests
// (Jest renders in light mode). Do not change them.
const light = {
  background: "#F4F5F7",
  surface: "#FFFFFF",
  surface2: "#EEF0F3",
  surface3: "#E3E6EA",
  text: "#111418",
  muted: "#5E6572",
  border: "#E4E7EC",
  primary: "#4F46E5",
  onPrimary: "#FFFFFF",
  primarySoft: "#EEF0FF",
  income: "#15803D",
  incomeSoft: "#E7F6EC",
  /** Income text on tinted fills (surface2, incomeSoft): 4.5:1 or better. */
  incomeText: "#146C34",
  danger: "#C62828",
  dangerSoft: "#FDECEC",
  warning: "#8F5500",
  warningSoft: "#FFF4E0",
  transfer: "#8A8F98",
  ai: "#6D28D9",
  aiSoft: "#F3EEFF",
  overlay: "rgba(16,24,40,0.35)",
  skeletonHighlight: "rgba(255,255,255,0.65)",
};

const dark: typeof light = {
  background: "#0A0B0E",
  surface: "#14161B",
  surface2: "#1C1F26",
  surface3: "#262A33",
  text: "#F3F4F6",
  muted: "#9AA1AD",
  border: "#262A33",
  primary: "#8B8DFF",
  onPrimary: "#0B0B1A",
  primarySoft: "#1F2040",
  income: "#4ADE80",
  incomeSoft: "#0F2A1A",
  incomeText: "#4ADE80",
  danger: "#F87171",
  dangerSoft: "#2E1416",
  warning: "#FBBF24",
  warningSoft: "#2E2410",
  transfer: "#8A8F98",
  ai: "#B79CFF",
  aiSoft: "#221A3A",
  overlay: "rgba(0,0,0,0.6)",
  skeletonHighlight: "rgba(255,255,255,0.06)",
};

export type Colors = typeof light;
export type Scheme = "light" | "dark";

export const palettes: Record<Scheme, Colors> = { light, dark };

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
    elevation: (level: Parameters<typeof elevation>[0]) => elevation(level, scheme),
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
