import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { ToastProvider } from "../components/Toast";
import { authClient } from "../lib/auth-client";

function RootNavigator() {
  const { data: session, isPending } = authClient.useSession();
  // Blank only until the first session check. Later refetches (after sign-up, sign-in,
  // focus) must not unmount the navigator, or screens lose their state.
  const [loaded, setLoaded] = useState(false);
  if (!isPending && !loaded) setLoaded(true);
  if (!loaded && isPending) return null;
  const signedIn = Boolean(session);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-account" options={{ presentation: "modal" }} />
        <Stack.Screen name="transaction/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="transaction/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="categories" options={{ headerShown: true, title: "Categories" }} />
        <Stack.Screen name="import" options={{ presentation: "modal" }} />
        <Stack.Screen name="recurring" options={{ headerShown: true, title: "Recurring" }} />
        <Stack.Screen name="settings/banks" options={{ headerShown: true, title: "Banks" }} />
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
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <StatusBar style="auto" />
        <RootNavigator />
      </ToastProvider>
    </QueryClientProvider>
  );
}
