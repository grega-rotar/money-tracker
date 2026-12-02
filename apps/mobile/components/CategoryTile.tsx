import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { Platform, StyleSheet, Text, View, type DimensionValue, type TextStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { categoryIcon, categoryInk, categoryTint, type IoniconName } from "../lib/category-style";
import { haptics, springs, useMotionEnabled } from "../lib/motion";
import { useTheme } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import { PressableScale } from "./motion";

/**
 * A square category tile: icon circle and name. Selected tiles get a soft fill, a
 * primary ring and a check badge (M14). Without `onPress` it is display-only.
 */
export function CategoryTile({
  name,
  icon,
  color,
  selected = false,
  onPress,
  width,
  testID,
  forceIcon,
  role = "radio",
}: {
  name: string;
  icon: string | null;
  color: string | null;
  selected?: boolean;
  onPress?: () => void;
  width?: DimensionValue;
  testID?: string;
  forceIcon?: IoniconName;
  role?: "radio" | "button";
}) {
  const { colors: c, scheme } = useTheme();
  const motion = useMotionEnabled();
  const col = color ?? c.transfer;
  const check = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    check.value = motion ? withSpring(selected ? 1 : 0, springs.press) : selected ? 1 : 0;
  }, [selected, motion, check]);
  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: check.value }], opacity: Math.min(1, check.value) }));
  const body = (
    <>
      <View style={[styles.icon, { backgroundColor: categoryTint(col, scheme) }]}>
        <Ionicons name={forceIcon ?? categoryIcon(icon)} size={21} color={categoryInk(col, scheme)} />
      </View>
      <Text
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[type.caption, styles.name, webHyphens, { color: c.text }]}
      >
        {name}
      </Text>
      {onPress ? (
        <Animated.View style={[styles.check, { backgroundColor: c.primary }, selected || !motion ? null : { opacity: 0 }, checkStyle]}>
          <Ionicons name="checkmark" size={12} color={c.onPrimary} />
        </Animated.View>
      ) : null}
    </>
  );
  const frame = [
    styles.tile,
    { width, backgroundColor: selected ? c.primarySoft : c.surface2, borderColor: selected ? c.primary : "transparent" },
  ];
  if (!onPress) {
    return (
      <View testID={testID} accessible accessibilityLabel={name} style={frame}>
        {body}
      </View>
    );
  }
  return (
    <PressableScale
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={name}
      accessibilityState={role === "radio" ? { checked: selected, selected } : undefined}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      scaleTo={0.95}
      style={frame}
    >
      {body}
    </PressableScale>
  );
}

/** Web: long single words ("Entertainment") break with a hyphen instead of mid-word. */
const webHyphens = Platform.OS === "web" ? ({ hyphens: "auto", overflowWrap: "break-word" } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  tile: {
    minHeight: 88,
    borderRadius: radius.lg,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 6,
  },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  name: { fontWeight: "600", textAlign: "center", fontSize: 12, lineHeight: 15 },
  check: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
});
