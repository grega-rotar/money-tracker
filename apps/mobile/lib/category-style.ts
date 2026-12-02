import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import { lighten, withAlpha, type Scheme } from "./theme";

export type IoniconName = ComponentProps<typeof Ionicons>["name"];

const FIXES: Record<string, string> = { ellipsis: "ellipsis-horizontal", tag: "pricetag" };

function exists(name: string): name is IoniconName {
  return Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name);
}

/** The category's Ionicon, tolerating names that only exist as `-outline` or need a fix. */
export function categoryIcon(icon: string | null | undefined): IoniconName {
  const name = icon ? (FIXES[icon] ?? icon) : "pricetag";
  if (exists(name)) return name;
  if (exists(`${name}-outline`)) return `${name}-outline` as IoniconName;
  return "pricetag";
}

/** Background of the round icon behind a category. */
export function categoryTint(color: string, scheme: Scheme): string {
  return withAlpha(color, scheme === "dark" ? 0.22 : 0.16);
}

/** Icon colour on top of `categoryTint`: lifted toward white in dark mode so it stays readable. */
export function categoryInk(color: string, scheme: Scheme): string {
  return scheme === "dark" ? lighten(color, 0.3) : color;
}

/** Up to two initials from a merchant or account name. */
export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?").slice(0, 2);
}
