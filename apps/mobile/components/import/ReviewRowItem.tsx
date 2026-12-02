import Ionicons from "@expo/vector-icons/Ionicons";
import { formatDayHeader, formatSignedMoney } from "@money/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { categoryIcon, categoryInk, categoryTint } from "../../lib/category-style";
import { haptics, useMotionEnabled } from "../../lib/motion";
import { confidenceOf, type ReviewRow } from "../../lib/smart-import";
import { useTheme } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";
import type { Category } from "../../lib/types";
import { amountColor } from "../AmountText";
import { Badge } from "../Badge";
import { MerchantAvatar } from "../MerchantAvatar";
import { FadeIn, PressableScale } from "../motion";

/**
 * One Smart import row: include checkbox, avatar with a confidence dot, description,
 * date and a one-tap category chip, then amount and badges. The body opens the editor.
 */
export function ReviewRowItem({
  row,
  category,
  index,
  onToggle,
  onEdit,
  onPickCategory,
}: {
  row: ReviewRow;
  category: Category | undefined;
  index: number;
  onToggle: () => void;
  onEdit: () => void;
  onPickCategory: () => void;
}) {
  const { colors: c, scheme } = useTheme();
  const motion = useMotionEnabled();
  const conf = row.edited ? "high" : confidenceOf(row.confidence);
  const dot = conf === "high" ? c.income : conf === "medium" ? c.warning : c.danger;
  const chipColor = category?.color ?? c.warning;
  // "AI suggested" (PRD UI-012): a dashed ai border until the user picks a category themselves.
  const aiSuggested = row.categorySource === "ai";
  return (
    <Animated.View layout={motion ? LinearTransition.duration(200) : undefined} exiting={motion ? FadeOut.duration(200) : undefined}>
      <FadeIn index={index} testID="smart-import-row" style={[styles.row, !row.include && { opacity: 0.5 }]}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Include ${row.description}`}
          accessibilityState={{ checked: row.include }}
          onPress={() => {
            haptics.selection();
            onToggle();
          }}
          hitSlop={12}
          style={[
            styles.check,
            row.include ? { backgroundColor: c.primary, borderColor: c.primary } : { borderColor: c.muted },
          ]}
        >
          {row.include ? <Ionicons name="checkmark" size={16} color={c.onPrimary} /> : null}
        </Pressable>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Edit ${row.description}`}
          onPress={onEdit}
          scaleTo={0.99}
          style={styles.body}
        >
          <MerchantAvatar name={row.description} category={category ?? null} isTransfer={row.isTransfer} dot={dot} />
          <View style={styles.middle}>
            <Text numberOfLines={1} style={[type.body, { color: c.text, fontWeight: "500" }]}>
              {row.description}
            </Text>
            <Text numberOfLines={1} style={[type.caption, { color: c.muted }]}>
              {formatDayHeader(row.date)}
            </Text>
          </View>
          <View style={styles.right}>
            <Text style={[type.callout, { color: amountColor(row.amount, row.isTransfer, c), fontWeight: "600", fontVariant: ["tabular-nums"] }]}>
              {formatSignedMoney(row.amount, row.currency)}
            </Text>
          </View>
        </PressableScale>
      </FadeIn>
      <View style={[styles.meta, !row.include && { opacity: 0.5 }]}>
        {row.isTransfer ? (
          <Badge label="Transfer" icon="swap-horizontal" />
        ) : (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={category ? `Category ${category.name}. Change` : `Pick category for ${row.description}`}
            onPress={onPickCategory}
            scaleTo={0.95}
            hitSlop={8}
            testID={aiSuggested ? "ai-suggested-chip" : undefined}
            style={[
              styles.chip,
              { backgroundColor: category ? categoryTint(chipColor, scheme) : c.warningSoft },
              aiSuggested ? { borderStyle: "dashed", borderColor: c.ai } : { borderStyle: "solid", borderColor: c.outline },
            ]}
          >
            <Ionicons
              name={category ? categoryIcon(category.icon) : "add-circle-outline"}
              size={14}
              color={category ? categoryInk(chipColor, scheme) : c.warning}
            />
            <Text numberOfLines={1} style={[type.caption, { fontWeight: "600", color: category ? c.text : c.warning }]}>
              {category ? category.name : "Pick category"}
            </Text>
          </PressableScale>
        )}
        {row.duplicate === "exact" ? <Badge label="Already imported" /> : null}
        {row.duplicate === "likely" ? <Badge label="Looks like a duplicate" /> : null}
        {row.edited ? <Badge label="Edited" tone="primary" /> : null}
        {!row.duplicate && conf === "medium" ? <Badge testID="confidence-badge" label="Check" tone="warning" icon="eye-outline" /> : null}
        {!row.duplicate && conf === "low" ? <Badge testID="confidence-badge" label="Unsure" tone="danger" icon="alert-circle-outline" /> : null}
        {!row.accountId ? <Badge label="No account" tone="danger" /> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingLeft: 16, minHeight: 64 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 12, paddingRight: 16, paddingVertical: 10 },
  middle: { flex: 1, minWidth: 0, gap: 2 },
  right: { alignItems: "flex-end", flexShrink: 0 },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: 92, paddingRight: 16, paddingBottom: 12, marginTop: -4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1.5, maxWidth: 180 },
});
