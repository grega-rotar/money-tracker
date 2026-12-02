import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/** Per-device preferences (PRD FR-13). Shared by every user on the device. */
export type Prefs = { haptics: boolean; reduceMotion: boolean };

export const DEFAULT_PREFS: Prefs = Object.freeze({ haptics: true, reduceMotion: false });

/** SecureStore key on native, localStorage key on web. */
export const PREFS_KEY = "prefs.v1";

const web = () => Platform.OS === "web";

function readRaw(): string | null {
  try {
    if (web()) return globalThis.localStorage?.getItem(PREFS_KEY) ?? null;
    return SecureStore.getItem(PREFS_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value: string) {
  try {
    if (web()) globalThis.localStorage?.setItem(PREFS_KEY, value);
    else void SecureStore.setItemAsync(PREFS_KEY, value).catch(() => undefined);
  } catch {
    // Private mode or a full store: the preference still applies for this session.
  }
}

/** Reads the stored prefs. Anything missing, corrupted or unreadable falls back to the defaults. */
export function loadPrefs(): Prefs {
  const raw = readRaw();
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_PREFS };
    const p = parsed as Record<string, unknown>;
    return {
      haptics: typeof p.haptics === "boolean" ? p.haptics : DEFAULT_PREFS.haptics,
      reduceMotion: typeof p.reduceMotion === "boolean" ? p.reduceMotion : DEFAULT_PREFS.reduceMotion,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

let current: Prefs | undefined;
const listeners = new Set<() => void>();

/** The prefs in memory, read from storage on first use (synchronously, so the first frame already obeys them). */
export function getPrefs(): Prefs {
  current ??= loadPrefs();
  return current;
}

/** Changes one pref: applies at once everywhere and persists it. */
export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  const prev = getPrefs();
  if (prev[key] === value) return;
  current = { ...prev, [key]: value };
  writeRaw(JSON.stringify(current));
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The current prefs; re-renders when one changes. */
export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, getPrefs, getPrefs);
}

/** Tests only: forget the in-memory copy so the next read comes from storage. */
export function resetPrefsCache() {
  current = undefined;
  for (const l of listeners) l();
}
