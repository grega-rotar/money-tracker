import { act, render, waitFor } from "@testing-library/react-native";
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
import { MotionOverride } from "../lib/motion";
import { mockFetch } from "../test/mock-fetch";

// `Stack` is the real navigator unless a test flips `mockStack.on`: then it renders nothing
// and records the props every `Stack.Screen` element receives (inside `Stack.Protected` too).
const mockStack = { on: false, screens: [] as { name: string; options?: Record<string, unknown> }[] };
jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router");
  const { createElement, Children, isValidElement } = jest.requireActual("react");
  const collect = (children: unknown) => {
    Children.forEach(children, (child: unknown) => {
      if (!isValidElement(child)) return;
      const el = child as { type: unknown; props: { name?: string; options?: Record<string, unknown>; children?: unknown } };
      if (el.type === actual.Stack.Screen) mockStack.screens.push({ name: el.props.name!, options: el.props.options });
      else collect(el.props.children);
    });
  };
  const Stack = (props: { children?: unknown }) => {
    if (!mockStack.on) return createElement(actual.Stack, props);
    mockStack.screens = [];
    collect(props.children);
    return null;
  };
  Stack.Screen = actual.Stack.Screen;
  Stack.Protected = actual.Stack.Protected;
  return { ...actual, Stack };
});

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

  it("wraps the whole app in GestureHandlerRootView (UI-009b)", async () => {
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });
    await renderRouter(routes, { initialUrl: "/" });
    expect(await screen.findByText("Log in to Money Tracker")).toBeOnTheScreen();
    const root = screen.getByTestId("gesture-root");
    expect(root).toContainElement(screen.getByText("Log in to Money Tracker"));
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

describe("stack screen transitions", () => {
  const MODALS = ["add-account", "transaction/new", "transaction/[id]", "import", "smart-import", "delete-account"];
  const PUSHED = ["categories", "recurring", "settings/banks", "insights"];

  beforeEach(() => {
    mockStack.on = true;
    mockStack.screens = [];
    mockFetch({ "GET /api/auth/get-session": { status: 200, body: null } });
  });
  afterEach(() => {
    mockStack.on = false;
  });
  const options = (name: string) => mockStack.screens.find((s) => s.name === name)?.options ?? {};

  it("slides modals up from the bottom and pushed screens in from the right when motion is enabled", async () => {
    render(
      <MotionOverride value={true}>
        <RootLayout />
      </MotionOverride>,
    );
    await waitFor(() => expect(mockStack.screens.length).toBeGreaterThan(0));
    for (const name of MODALS) {
      expect(options(name)).toMatchObject({ presentation: "modal", animation: "slide_from_bottom" });
    }
    for (const name of PUSHED) expect(options(name)).toMatchObject({ animation: "slide_from_right" });
    for (const name of [...MODALS, ...PUSHED]) expect(options(name).animationDuration).toBeUndefined();
  });

  it("fades every screen in 150 ms when motion is off; modals stay modal", async () => {
    render(<RootLayout />);
    await waitFor(() => expect(mockStack.screens.length).toBeGreaterThan(0));
    expect(mockStack.screens.map((s) => s.name)).toEqual(
      expect.arrayContaining(["(tabs)", "(auth)", ...MODALS, ...PUSHED]),
    );
    for (const s of mockStack.screens) {
      expect(s.options).toMatchObject({ animation: "fade", animationDuration: 150 });
    }
    for (const name of MODALS) expect(options(name).presentation).toBe("modal");
  });
});
