import { act } from "@testing-library/react-native";
import * as Font from "expo-font";
import { renderRouter, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import * as SplashScreen from "expo-splash-screen";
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

describe("fonts and splash", () => {
  const routes = {
    _layout: RootLayout,
    "(auth)/_layout": AuthLayout,
    "(auth)/login": LoginScreen,
    "(tabs)/_layout": TabsLayout,
    "(tabs)/index": HomeScreen,
  };
  const useFonts = Font.useFonts as jest.Mock;

  afterEach(() => {
    useFonts.mockImplementation(() => [true, null]);
    jest.useRealTimers();
  });

  it("holds the splash at module load and loads the four Nunito weights", async () => {
    // Called once when `_layout.tsx` was first imported, before any render.
    expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalled();
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });
    await renderRouter(routes, { initialUrl: "/" });
    expect(Object.keys(useFonts.mock.calls[0]![0]).sort()).toEqual([
      "Nunito_500Medium",
      "Nunito_700Bold",
      "Nunito_800ExtraBold",
      "Nunito_900Black",
    ]);
  });

  it("renders the navigator at once when the fonts are loaded", async () => {
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });
    await renderRouter(routes, { initialUrl: "/" });
    expect(await screen.findByText("Log in to Money Tracker")).toBeOnTheScreen();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  it("waits up to 3000 ms for fonts, then falls back to the system font", async () => {
    jest.useFakeTimers();
    useFonts.mockImplementation(() => [false, null]);
    (SplashScreen.hideAsync as jest.Mock).mockClear();
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });
    await renderRouter(routes, { initialUrl: "/" });

    await act(async () => {
      jest.advanceTimersByTime(2999);
    });
    expect(screen.queryByTestId("root-navigator-pending")).toBeOnTheScreen();
    expect(screen.queryByText("Log in to Money Tracker")).not.toBeOnTheScreen();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId("root-navigator-pending")).not.toBeOnTheScreen();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
    jest.useRealTimers();
    expect(await screen.findByText("Log in to Money Tracker")).toBeOnTheScreen();
  });
});
