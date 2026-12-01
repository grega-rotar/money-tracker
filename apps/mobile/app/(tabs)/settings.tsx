import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Body, Button, Heading, Screen } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

export default function SettingsScreen() {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();

  async function logOut() {
    await authClient.signOut();
    queryClient.clear();
  }

  return (
    <Screen>
      <Heading>Settings</Heading>
      {session ? <Body muted>Signed in as {session.user.email}</Body> : null}
      <Button title="Categories" variant="secondary" onPress={() => router.push("/categories")} />
      <Button title="Log out" variant="secondary" onPress={logOut} />
    </Screen>
  );
}
