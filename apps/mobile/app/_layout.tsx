import { Nunito_500Medium } from "@expo-google-fonts/nunito/500Medium";
import { Nunito_700Bold } from "@expo-google-fonts/nunito/700Bold";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import { Nunito_900Black } from "@expo-google-fonts/nunito/900Black";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import type { NativeStackNavigationOptions } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { CelebrationHost } from "../components/CelebrationSheet";
import { ToastProvider } from "../components/Toast";
import { authClient } from "../lib/auth-client";
import { durations, useMotionEnabled } from "../lib/motion";
import { palettes, useScheme } from "../lib/theme";

// Keep the splash up until the Nunito fonts are ready (or FONT_TIMEOUT_MS has passed).
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** How long to wait for fonts before rendering with the system font (PRD FR-2). */
const FONT_TIMEOUT_MS = 3000;

/** True once the fonts loaded, failed, or FONT_TIMEOUT_MS passed. Hides the splash then. */
function useFontsReady(): boolean {
  const [loaded, error] = useFonts({ Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });
  const [timedOut, setTimedOut] = useState(false);
  const settled = loaded || Boolean(error);
  useEffect(() => {
    if (settled) return;
    const t = setTimeout(() => setTimedOut(true), FONT_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [settled]);
  const ready = settled || timedOut;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  return ready;
}

// Web: a visible focus ring on every pressable for keyboard users, and a canvas colour
// behind the app so overscroll never flashes white.
if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("mt-web-css")) {
  const style = document.createElement("style");
  style.id = "mt-web-css";
  style.textContent = `
    [role="button"]:focus-visible, [role="link"]:focus-visible, [role="radio"]:focus-visible,
    [role="tab"]:focus-visible, [role="checkbox"]:focus-visible, [role="switch"]:focus-visible, a:focus-visible {
      outline: 2px solid ${palettes.light.primary}; outline-offset: 2px;
    }
    /* Text fields show focus on their own wrapper border; drop the browser's inner box. */
    input:focus, input:focus-visible, textarea:focus, textarea:focus-visible { outline: none; }
    html, body { background: ${palettes.light.background}; }
    @media (prefers-color-scheme: dark) {
      [role="button"]:focus-visible, [role="link"]:focus-visible, [role="radio"]:focus-visible,
      [role="tab"]:focus-visible, [role="checkbox"]:focus-visible, [role="switch"]:focus-visible, a:focus-visible {
        outline-color: ${palettes.dark.primary};
      }
      html, body { background: ${palettes.dark.background}; }
    }
  `;
  document.head.appendChild(style);
}

function useNavigationTheme() {
  const scheme = useScheme();
  const c = palettes[scheme];
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: { ...base.colors, primary: c.primary, background: c.background, card: c.surface, text: c.text, border: c.outline },
  };
}

/** A screen fade used for every route when motion is disabled (PRD §8.5, FR-16). */
const FADE = { animation: "fade", animationDuration: durations.fast } as const;

/**
 * Stack transitions (PRD UI-006, FR-16): on native, modals slide up from the bottom and
 * pushed screens slide in from the right. With motion disabled every screen fades in
 * 150 ms; modals keep `presentation: "modal"`.
 */
function screenOptions(motion: boolean): Record<"plain" | "modal" | "pushed", NativeStackNavigationOptions> {
  return {
    plain: motion ? {} : FADE,
    modal: { presentation: "modal", ...(motion ? { animation: "slide_from_bottom" } : FADE) },
    pushed: motion ? { animation: "slide_from_right" } : FADE,
  };
}

function RootNavigator() {
  const { data: session, isPending } = authClient.useSession();
  const motion = useMotionEnabled();
  const scheme = useScheme();
  const c = palettes[scheme];
  // Blank only until the first session check. Later refetches (after sign-up, sign-in,
  // focus) must not unmount the navigator, or screens lose their state.
  const [loaded, setLoaded] = useState(false);
  if (!isPending && !loaded) setLoaded(true);
  if (!loaded && isPending) return null;
  const signedIn = Boolean(session);
  // Pushed screens keep a quiet back-only header; the screen draws its own big title.
  const pushed = {
    headerShown: true,
    headerTitle: "",
    headerShadowVisible: false,
    headerStyle: { backgroundColor: c.background },
    headerTintColor: c.text,
    headerBackButtonDisplayMode: "minimal" as const,
  };

  const opts = screenOptions(motion);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={opts.plain} />
        <Stack.Screen name="add-account" options={opts.modal} />
        <Stack.Screen name="transaction/new" options={opts.modal} />
        <Stack.Screen name="transaction/[id]" options={opts.modal} />
        <Stack.Screen name="categories" options={{ ...pushed, ...opts.pushed }} />
        <Stack.Screen name="import" options={opts.modal} />
        <Stack.Screen name="smart-import" options={opts.modal} />
        <Stack.Screen name="insights" options={{ headerShown: false, ...opts.pushed }} />
        <Stack.Screen name="recurring" options={{ ...pushed, ...opts.pushed }} />
        <Stack.Screen name="settings/banks" options={{ ...pushed, ...opts.pushed }} />
        <Stack.Screen name="delete-account" options={opts.modal} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" options={opts.plain} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
  );
  const theme = useNavigationTheme();
  const fontsReady = useFontsReady();
  const scheme = useScheme();
  // Swipeable transaction rows need the gesture root above everything (PRD §9).
  return (
    <GestureHandlerRootView testID="gesture-root" style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <StatusBar style="auto" />
            {fontsReady ? (
              <>
                <RootNavigator />
                {/* Milestone celebrations outlive the screen that triggered them (PRD FR-10). */}
                <CelebrationHost />
              </>
            ) : (
              <View testID="root-navigator-pending" style={{ flex: 1, backgroundColor: palettes[scheme].background }} />
            )}
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
