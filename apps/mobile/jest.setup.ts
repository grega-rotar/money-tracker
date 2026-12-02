// Gesture handler: its official Jest setup (no native module; swipeables render their panes).
import "react-native-gesture-handler/jestSetup";

// In-memory replacement for expo-secure-store (no native module in Jest).
jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
    deleteItemAsync: async (k: string) => void store.delete(k),
  };
});

// No app manifest under Jest: resolve deep links with the app's scheme from app.json.
jest.mock("expo-linking", () => ({
  ...jest.requireActual("expo-linking"),
  createURL: (path: string) => `moneytracker://${path.replace(/^\//, "")}`,
}));

// Reanimated: animations resolve to their end state (see test/reanimated-mock.ts).
jest.mock("react-native-reanimated", () => jest.requireActual("./test/reanimated-mock"));
// expo-router/testing-library re-mocks Reanimated with `react-native-reanimated/mock`, which
// throws under Jest; point that at the same stand-in.
jest.mock("react-native-reanimated/mock", () => jest.requireActual("./test/reanimated-mock"));

// Haptics are a native-only nicety; no-ops under Jest.
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));

// Fonts are "loaded" at once under Jest; tests can override `useFonts` per case.
jest.mock("expo-font", () => ({
  useFonts: jest.fn(() => [true, null]),
  loadAsync: jest.fn(async () => undefined),
  isLoaded: jest.fn(() => true),
}));

// The native splash screen: no-ops under Jest.
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
  setOptions: jest.fn(),
}));
// Worklets (used directly by gesture handler's ReanimatedSwipeable): its official mock.
jest.mock("react-native-worklets", () => jest.requireActual("react-native-worklets/src/mock"));
