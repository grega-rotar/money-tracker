import { COMMON_CURRENCIES } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Platform } from "react-native";
import { Body, Button, Heading, Screen } from "../../components/ui";
import { Chips } from "../../components/Chips";
import { useToast } from "../../components/Toast";
import { api } from "../../lib/api";
import { authClient } from "../../lib/auth-client";

export default function SettingsScreen() {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const toast = useToast();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ email: string; baseCurrency: string }>("/me"),
    enabled: Boolean(session),
  });
  const setBase = useMutation({
    mutationFn: (baseCurrency: string) => api("/me", { method: "PATCH", body: { baseCurrency } }),
    onSuccess: async () => {
      // Every total and converted amount depends on the base currency.
      await queryClient.invalidateQueries();
      toast("Base currency updated");
    },
  });

  async function logOut() {
    await authClient.signOut();
    // Switch to Log in (unmounting signed-in screens) before dropping cached data, so
    // nothing refetches without a session.
    await authClient.getSession();
    queryClient.clear();
  }

  return (
    <Screen>
      <Heading>Settings</Heading>
      {session ? <Body muted>Signed in as {session.user.email}</Body> : null}
      {me.data ? (
        <Chips
          label="Base currency"
          options={COMMON_CURRENCIES.map((cur) => ({ value: cur, label: cur }))}
          value={me.data.baseCurrency}
          onChange={(cur) => setBase.mutate(cur)}
        />
      ) : null}
      <Button title="Banks" variant="secondary" onPress={() => router.push("/settings/banks")} />
      <Button title="Import Revolut CSV" variant="secondary" onPress={() => router.push("/import")} />
      <Button title="Categories" variant="secondary" onPress={() => router.push("/categories")} />
      <Button title="Recurring payments" variant="secondary" onPress={() => router.push("/recurring")} />
      {Platform.OS === "web" ? (
        <Button title="Export CSV" variant="secondary" onPress={() => window.location.assign("/api/export.csv")} />
      ) : null}
      <Button title="Log out" variant="secondary" onPress={logOut} />
      <Button title="Delete account" variant="danger" onPress={() => router.push("/delete-account")} />
    </Screen>
  );
}
