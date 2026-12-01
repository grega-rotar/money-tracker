import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { apiOrigin } from "./config";

/** Absolute URL of an app screen, for links sent by email. */
export function appUrl(path: string): string {
  return Platform.OS === "web" ? `${apiOrigin()}${path}` : Linking.createURL(path);
}
