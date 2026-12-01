import { useColorScheme } from "react-native";

const light = {
  background: "#FFFFFF",
  surface: "#F4F5F7",
  text: "#111418",
  muted: "#6B7280",
  border: "#E2E4E8",
  primary: "#1F6FEB",
  onPrimary: "#FFFFFF",
  income: "#15803D",
  danger: "#C62828",
  warning: "#B26A00",
  transfer: "#8A8F98",
};

const dark: typeof light = {
  background: "#0E1116",
  surface: "#171B22",
  text: "#F2F4F7",
  muted: "#9AA3AF",
  border: "#2A303A",
  primary: "#4C8DFF",
  onPrimary: "#FFFFFF",
  income: "#4ADE80",
  danger: "#F87171",
  warning: "#FBBF24",
  transfer: "#8A8F98",
};

export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
