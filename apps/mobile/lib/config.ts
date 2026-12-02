import { Platform } from "react-native";

/**
 * Origin of the API. On web the app and API share one origin (Caddy in production,
 * the Metro dev-server proxy locally), so the session cookie works with SameSite=Lax.
 * Native apps call the server directly.
 */
export function apiOrigin(): string {
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return process.env.EXPO_PUBLIC_API_URL ?? "https://rovia.net";
}
