import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Platform } from "react-native";
import { ToastProvider } from "../components/Toast";
import { authClient } from "../lib/auth-client";
import { palettes, useScheme } from "../lib/theme";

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
    colors: { ...base.colors, primary: c.primary, background: c.background, card: c.surface, text: c.text, border: c.border },
  };
}

function RootNavigator() {
  const { data: session, isPending } = authClient.useSession();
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

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-account" options={{ presentation: "modal" }} />
        <Stack.Screen name="transaction/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="transaction/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="categories" options={pushed} />
        <Stack.Screen name="import" options={{ presentation: "modal" }} />
        <Stack.Screen name="smart-import" options={{ presentation: "modal" }} />
        <Stack.Screen name="insights" options={{ headerShown: false }} />
        <Stack.Screen name="recurring" options={pushed} />
        <Stack.Screen name="settings/banks" options={pushed} />
        <Stack.Screen name="delete-account" options={{ presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
  );
  const theme = useNavigationTheme();
  return (
    <ThemeProvider value={theme}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <StatusBar style="auto" />
          <RootNavigator />
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
