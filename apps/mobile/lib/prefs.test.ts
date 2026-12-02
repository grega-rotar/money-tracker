import { act, renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import { DEFAULT_PREFS, loadPrefs, PREFS_KEY, resetPrefsCache, setPref, usePrefs } from "./prefs";

const secureStore = jest.requireMock("expo-secure-store") as { __store: Map<string, string> };

const original = Platform.OS;
const setOS = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true });

afterEach(() => {
  setOS(original);
  secureStore.__store.clear();
  resetPrefsCache();
  delete (globalThis as { localStorage?: unknown }).localStorage;
  jest.restoreAllMocks();
});

describe("prefs (PRD UI-015, FR-13)", () => {
  it("defaults to haptics on and reduce motion off", () => {
    expect(DEFAULT_PREFS).toEqual({ haptics: true, reduceMotion: false });
    expect(loadPrefs()).toEqual({ haptics: true, reduceMotion: false });
  });

  it('setPref("reduceMotion", true) persists under prefs.v1 in SecureStore; a fresh loadPrefs() reads it back', () => {
    setPref("reduceMotion", true);
    expect(PREFS_KEY).toBe("prefs.v1");
    expect(JSON.parse(secureStore.__store.get("prefs.v1")!)).toEqual({ haptics: true, reduceMotion: true });
    resetPrefsCache();
    expect(loadPrefs()).toEqual({ haptics: true, reduceMotion: true });
  });

  it('a corrupted stored value ("{") loads the defaults', () => {
    secureStore.__store.set("prefs.v1", "{");
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it("non-boolean fields fall back to their defaults", () => {
    secureStore.__store.set("prefs.v1", JSON.stringify({ haptics: "no", reduceMotion: true }));
    expect(loadPrefs()).toEqual({ haptics: true, reduceMotion: true });
    secureStore.__store.set("prefs.v1", "null");
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it("on web it uses localStorage under prefs.v1", () => {
    setOS("web");
    const mem = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) },
      configurable: true,
      writable: true,
    });
    setPref("haptics", false);
    expect(JSON.parse(mem.get("prefs.v1")!)).toEqual({ haptics: false, reduceMotion: false });
    expect(secureStore.__store.size).toBe(0);
    resetPrefsCache();
    expect(loadPrefs()).toEqual({ haptics: false, reduceMotion: false });
  });

  it("on web a localStorage.getItem that throws loads the defaults without crashing, and setPref still applies", async () => {
    setOS("web");
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
      configurable: true,
      writable: true,
    });
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    const { result } = await renderHook(() => usePrefs());
    expect(result.current).toEqual(DEFAULT_PREFS);
    await act(() => setPref("reduceMotion", true));
    expect(result.current.reduceMotion).toBe(true);
  });

  it("usePrefs re-renders when a pref changes", async () => {
    const { result } = await renderHook(() => usePrefs());
    expect(result.current.haptics).toBe(true);
    await act(() => setPref("haptics", false));
    expect(result.current.haptics).toBe(false);
  });
});
