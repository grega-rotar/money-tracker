import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { apiOrigin } from "./config";

export const authClient = createAuthClient({
  baseURL: `${apiOrigin()}/api/auth`,
  // Resolve fetch per request (not once at import) so it can be replaced in tests.
  fetchOptions: { customFetchImpl: (input, init) => globalThis.fetch(input, init) },
  // Web relies on the HttpOnly session cookie. Native keeps the session in secure storage.
  plugins:
    Platform.OS === "web"
      ? []
      : [expoClient({ scheme: "moneytracker", storagePrefix: "moneytracker", storage: SecureStore })],
});
