import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from "react-native";
import { categoryIcon, categoryInk, categoryTint } from "../lib/category-style";
import { haptics } from "../lib/motion";
import { useColors, useTheme } from "../lib/theme";
import { radius, space, type } from "../lib/tokens";
import { PressableScale } from "./motion";

/** One selectable pill (40 tall, 4 hit slop). Used by every pill picker. */
export function Pill({
  label,
  selected,
  onPress,
  leading,
  role = "radio",
  onLayout,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  role?: "radio" | "button";
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const c = useColors();
  return (
    <PressableScale
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === "radio" ? { selected, checked: selected } : { selected }}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      onLayout={onLayout}
      scaleTo={0.95}
      hitSlop={4}
      style={[styles.pill, { backgroundColor: selected ? c.primary : c.surface2, paddingLeft: leading ? 6 : 16 }]}
    >
      {leading}
      <Text numberOfLines={1} style={[type.callout, { color: selected ? c.onPrimary : c.text, fontWeight: selected ? "600" : "500" }]}>
        {label}
      </Text>
    </PressableScale>
  );
}

type Option<T extends string> = { value: T; label: string; leading?: ReactNode };

/**
 * A single-choice group of pills. `scroll` lays them out in one horizontal line and
 * brings the selected one into view on mount (drill-down from Home).
 */
export function PillGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  scroll,
  showLabel = true,
  hint,
}: {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange: (v: T) => void;
  scroll?: boolean;
  showLabel?: boolean;
  hint?: string;
}) {
  const c = useColors();
  const bleed = useBleed();
  const ref = useRef<{ scrollTo: (o: { x: number; animated?: boolean }) => void } | null>(null);
  const scrolled = useRef(false);
  const pills = options.map((o) => (
    <Pill
      key={o.value}
      label={o.label}
      leading={o.leading}
      selected={o.value === value}
      onPress={() => onChange(o.value)}
      onLayout={
        scroll && o.value === value
          ? (e) => {
              if (scrolled.current) return;
              scrolled.current = true;
              ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 16), animated: false });
            }
          : undefined
      }
    />
  ));
  return (
    <View style={{ gap: 8 }}>
      {showLabel ? <Text style={[type.caption, { color: c.muted }]}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        {scroll ? (
          <ScrollView
            ref={ref as never}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.scrollRow, { paddingHorizontal: bleed }]}
            style={{ marginHorizontal: -bleed }}
          >
            {pills}
          </ScrollView>
        ) : (
          <View style={styles.wrapRow}>{pills}</View>
        )}
      </View>
      {hint ? <Text style={[type.caption, { color: c.muted }]}>{hint}</Text> : null}
    </View>
  );
}

/** Kept for currency pickers: a labelled group of plain pills. */
export function Chips<T extends string>(props: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return <PillGroup {...props} />;
}

/** Account picker as pills. Pass `all` to offer an "All" pill first (filters). */
export function AccountPills({
  accounts,
  value,
  onChange,
  all,
  scroll,
  showLabel = true,
  hint,
}: {
  accounts: { id: string; name: string }[];
  value: string | null;
  onChange: (id: string) => void;
  all?: boolean;
  scroll?: boolean;
  showLabel?: boolean;
  hint?: string;
}) {
  const options = [...(all ? [{ value: "all", label: "All" }] : []), ...accounts.map((a) => ({ value: a.id, label: a.name }))];
  return (
    <PillGroup label="Account" options={options} value={all ? (value ?? "all") : value} onChange={onChange} scroll={scroll} showLabel={showLabel} hint={hint} />
  );
}

/** A 28 icon circle in the category colour, sitting inside a pill. */
export function CategoryDot({ icon, color, selected }: { icon: string | null; color: string | null; selected?: boolean }) {
  const { colors: c, scheme } = useTheme();
  const col = color ?? c.transfer;
  return (
    <View style={[styles.dot, { backgroundColor: selected ? "rgba(255,255,255,0.22)" : categoryTint(col, scheme) }]}>
      <Ionicons name={categoryIcon(icon)} size={15} color={selected ? c.onPrimary : categoryInk(col, scheme)} />
    </View>
  );
}

/** The Transactions category filter: "All" then every category with its icon. */
export function CategoryFilterBar({
  categories,
  value,
  onChange,
}: {
  categories: { id: string; name: string; icon: string; color: string }[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const options = [
    { value: "all", label: "All" },
    ...categories.map((cat) => ({
      value: cat.id,
      label: cat.name,
      leading: <CategoryDot icon={cat.icon} color={cat.color} selected={cat.id === value} />,
    })),
  ];
  return <PillGroup label="Category" options={options} value={value ?? "all"} onChange={onChange} scroll showLabel={false} />;
}

/**
 * Scrolling rows bleed to the screen edges by the screen gutter on phones and tablets.
 * Once the 720 column no longer fills the window, they stay inside it.
 */
function useBleed(): number {
  const width = useWindowDimensions().width;
  if (width > 720) return 0;
  return width >= 600 ? space.xxl : space.lg;
}

const styles = StyleSheet.create({
  pill: { height: 40, borderRadius: radius.pill, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  scrollRow: { gap: 8, paddingVertical: 4 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
