import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { haptics, springs, useMotionEnabled } from "../lib/motion";
import { useTheme } from "../lib/theme";
import { radius, type } from "../lib/tokens";

/** A pill track with a sliding thumb (M15). Items are tabs. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const { colors: c, scheme } = useTheme();
  const motion = useMotionEnabled();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const seg = width ? (width - 8) / options.length : 0;
  const x = useSharedValue(index * seg);
  useEffect(() => {
    x.value = motion ? withSpring(index * seg, springs.press) : index * seg;
  }, [index, seg, motion, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: c.surface2 }]}
    >
      {seg ? (
        <Animated.View
          style={[styles.thumb, { width: seg, backgroundColor: scheme === "dark" ? c.surface3 : c.surface, borderWidth: 2, borderColor: c.outline }, thumb]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              haptics.selection();
              onChange(o.value);
            }}
            hitSlop={4}
            style={styles.item}
          >
            <Text numberOfLines={1} style={[type.callout, { color: selected ? c.text : c.muted, fontWeight: selected ? "600" : "500" }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", height: 40, borderRadius: radius.pill, padding: 4 },
  thumb: { position: "absolute", top: 4, bottom: 4, left: 4, borderRadius: radius.pill },
  item: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
});
