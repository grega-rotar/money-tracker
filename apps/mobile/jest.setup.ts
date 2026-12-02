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
