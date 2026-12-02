import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { categoryIcon, categoryInk, categoryTint, initials, type IoniconName } from "../lib/category-style";
import { useTheme } from "../lib/theme";
import { type } from "../lib/tokens";

/**
 * A round avatar for a row: the category icon on its tint, the merchant's initials when
 * uncategorised, or the swap icon for transfers. Decorative (the row carries the label).
 */
export function MerchantAvatar({
  name,
  category,
  isTransfer,
  icon,
  tint,
  size = 40,
  dot,
}: {
  name: string;
  category?: { icon: string | null; color: string | null } | null;
  isTransfer?: boolean;
  /** Force an icon (accounts, banks, recurring). */
  icon?: IoniconName;
  /** Background and ink for a forced icon. */
  tint?: { bg: string; fg: string };
  size?: number;
  /** A small status dot at the bottom right (Smart Import confidence). */
  dot?: string;
}) {
  const { colors: c, scheme } = useTheme();
  const iconSize = Math.round(size * 0.5);
  let content;
  let bg = c.surface2;
  if (isTransfer) {
    content = <Ionicons name="swap-horizontal" size={iconSize} color={c.transfer} />;
  } else if (icon) {
    bg = tint?.bg ?? c.primarySoft;
    content = <Ionicons name={icon} size={iconSize} color={tint?.fg ?? c.primary} />;
  } else if (category) {
    const color = category.color ?? c.transfer;
    bg = categoryTint(color, scheme);
    content = <Ionicons name={categoryIcon(category.icon)} size={iconSize} color={categoryInk(color, scheme)} />;
  } else {
    content = <Text style={[type.callout, { color: c.muted, fontWeight: "600", fontSize: size * 0.36 }]}>{initials(name)}</Text>;
  }
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>{content}</View>
      {dot ? <View style={[styles.dot, { backgroundColor: dot, borderColor: c.surface }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  dot: { position: "absolute", right: -2, bottom: -2, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
});
