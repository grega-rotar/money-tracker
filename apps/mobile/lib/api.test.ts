import { Platform } from "react-native";
import { api } from "./api";

const secureStore = jest.requireMock("expo-secure-store") as { __store: Map<string, string> };

describe("api on native", () => {
  const realFetch = globalThis.fetch;
  const realOS = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    // What @better-auth/expo keeps in secure storage after a native sign-in.
    secureStore.__store.set(
      "moneytracker_cookie",
      JSON.stringify({ "better-auth.session_token": { value: "abc", expires: "2099-01-01T00:00:00.000Z" } }),
    );
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })) as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    secureStore.__store.clear();
    Object.defineProperty(Platform, "OS", { value: realOS, configurable: true });
  });

  it("sends the stored session cookie as a string", async () => {
    await api("/transactions?month=2026-12");
    const init = (globalThis.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, unknown>).cookie).toBe("better-auth.session_token=abc");
    expect(init.credentials).toBe("omit");
  });
});
