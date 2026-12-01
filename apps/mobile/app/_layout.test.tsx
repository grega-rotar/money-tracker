import { renderRouter, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import AuthLayout from "./(auth)/_layout";
import LoginScreen from "./(auth)/login";
import TabsLayout from "./(tabs)/_layout";
import HomeScreen from "./(tabs)/index";
import RootLayout from "./_layout";
import ResetPasswordScreen from "./reset-password";
import { mockFetch } from "../test/mock-fetch";

describe("app root", () => {
  it("renders the Log in screen when no session token is stored", async () => {
    // Nothing in secure storage, and the server answers "no session".
    expect((SecureStore as unknown as { __store: Map<string, string> }).__store.size).toBe(0);
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });

    await renderRouter(
      {
        _layout: RootLayout,
        "(auth)/_layout": AuthLayout,
        "(auth)/login": LoginScreen,
        "(tabs)/_layout": TabsLayout,
        "(tabs)/index": HomeScreen,
      },
      { initialUrl: "/" },
    );

    expect(await screen.findByText("Log in to Money Tracker")).toBeOnTheScreen();
  });

  it("opens the reset form from an email link even when already signed in", async () => {
    mockFetch({
      "GET /api/auth/get-session": {
        status: 200,
        body: {
          session: { id: "s1", userId: "u1", token: "t", expiresAt: "2099-01-01T00:00:00.000Z" },
          user: { id: "u1", email: "ana@example.test", emailVerified: true, name: "" },
        },
      },
    });

    await renderRouter(
      {
        _layout: RootLayout,
        "(auth)/_layout": AuthLayout,
        "(auth)/login": LoginScreen,
        "(tabs)/_layout": TabsLayout,
        "(tabs)/index": HomeScreen,
        "reset-password": ResetPasswordScreen,
      },
      { initialUrl: "/reset-password?token=reset-token-123" },
    );

    expect(await screen.findByText("Choose a new password")).toBeOnTheScreen();
  });
});
