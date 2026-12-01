import { COMMON_CURRENCIES } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Body, Button, Heading, Screen } from "../../components/ui";
import { Chips } from "../../components/Chips";
import { useToast } from "../../components/Toast";
import { api } from "../../lib/api";
import { authClient } from "../../lib/auth-client";

export default function SettingsScreen() {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const toast = useToast();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ email: string; baseCurrency: string }>("/me") });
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
      <Button title="Log out" variant="secondary" onPress={logOut} />
    </Screen>
  );
}
