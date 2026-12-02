import { useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { Category } from "../lib/types";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import { BottomSheet } from "./BottomSheet";
import { CategoryTile } from "./CategoryTile";

const GAP = 8;

/** Tiles laid out in `cols` columns, sized from the measured width. */
export function TileGrid<T>({ items, render, cols }: { items: T[]; render: (item: T, width: number | `${number}%`) => React.ReactNode; cols: number }) {
  const [width, setWidth] = useState(0);
  const tile = width ? Math.floor((width - GAP * (cols - 1)) / cols) : (`${Math.floor(100 / cols) - 2}%` as const);
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {items.map((item) => render(item, tile))}
    </View>
  );
}

/**
 * One-tap category picking: a radiogroup of tiles, 4 columns on phones (3 below 360
 * wide) and 6 from 600 wide. Over 12 categories it shows 11 plus "More", which opens the full grid.
 */
export function CategoryGrid({
  categories,
  value,
  onChange,
  label = "Category",
  showLabel = true,
  limit = 12,
}: {
  categories: Category[];
  value: string | null;
  onChange: (id: string) => void;
  label?: string;
  showLabel?: boolean;
  limit?: number;
}) {
  const c = useColors();
  const windowWidth = useWindowDimensions().width;
  // Narrow phones get 3 columns so names keep 12px text.
  const cols = windowWidth >= 600 ? 6 : windowWidth < 360 ? 3 : 4;
  const [more, setMore] = useState(false);
  const overflow = categories.length > limit;
  let shown = overflow ? categories.slice(0, limit - 1) : categories;
  // Keep the chosen category visible even when it sits behind "More".
  const chosen = categories.find((cat) => cat.id === value);
  if (overflow && chosen && !shown.includes(chosen)) shown = [...shown.slice(0, limit - 2), chosen];
  type Item = Category | "more";
  const items: Item[] = overflow ? [...shown, "more"] : shown;
  return (
    <View style={{ gap: 8 }}>
      {showLabel ? <Text style={[type.caption, { color: c.muted }]}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label}>
        <TileGrid
          cols={cols}
          items={items}
          render={(item, width) =>
            item === "more" ? (
              <View key="more" style={{ width }}>
                <CategoryTileMore onPress={() => setMore(true)} />
              </View>
            ) : (
              <CategoryTile
                key={item.id}
                width={width}
                name={item.name}
                icon={item.icon}
                color={item.color}
                selected={item.id === value}
                onPress={() => onChange(item.id)}
              />
            )
          }
        />
      </View>
      {overflow ? (
        <BottomSheet visible={more} onClose={() => setMore(false)} title="All categories">
          <View accessibilityRole="radiogroup" accessibilityLabel={label}>
            <TileGrid
              cols={cols}
              items={categories}
              render={(item, width) => (
                <CategoryTile
                  key={item.id}
                  width={width}
                  name={item.name}
                  icon={item.icon}
                  color={item.color}
                  selected={item.id === value}
                  onPress={() => {
                    onChange(item.id);
                    setMore(false);
                  }}
                />
              )}
            />
          </View>
        </BottomSheet>
      ) : null}
    </View>
  );
}

function CategoryTileMore({ onPress }: { onPress: () => void }) {
  const c = useColors();
  return <CategoryTile name="More" icon="ellipsis-horizontal" color={c.muted} onPress={onPress} role="button" />;
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
});
