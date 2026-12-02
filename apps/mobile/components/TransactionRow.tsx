import Ionicons from "@expo/vector-icons/Ionicons";
import { formatSignedMoney } from "@money/core";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type AccessibilityActionEvent } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { haptics, springs, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import type { Transaction } from "../lib/types";
import { AmountText } from "./AmountText";
import { installFocusRing } from "./Chunky";
import { MerchantAvatar } from "./MerchantAvatar";
import { PressableScale } from "./motion";

/** Horizontal travel before a swipe starts, so vertical scroll wins (PRD §9: activeOffsetX ±12). */
export const SWIPE_ACTIVE_OFFSET = 12;
/** Width of each swipe pane; also the haptic threshold (PRD §8.6). */
const PANE_WIDTH = 80;
/** A new row pops in from this scale (PRD UI-009b). */
export const NEW_ROW_FROM = 0.9;
/** A click this soon after a swipe settles belongs to the swipe, not to the row. */
const DRAG_CLICK_MS = 350;
/** How long a new row's primarySoft flash stays. */
const FLASH_MS = 600;

type IconName = ComponentProps<typeof Ionicons>["name"];

/** One swipe pane: an 80-wide solid face that darkens to its lip while pressed. */
function SwipePane({
  testID,
  icon,
  label,
  face,
  lip,
  ink,
  side,
  translation,
  onPress,
}: {
  testID: string;
  icon: IconName;
  label: string;
  face: string;
  lip: string;
  ink: string;
  side: "left" | "right";
  translation: SharedValue<number>;
  onPress: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  // Icon grows 0.6 → 1 as the drag goes from 0 to 80.
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(Math.abs(translation.value), [0, PANE_WIDTH], [0.6, 1], Extrapolation.CLAMP) }],
  }));
  // One light haptic when the drag crosses the pane width (native only, see lib/motion).
  useAnimatedReaction(
    () => (side === "right" ? -translation.value : translation.value) >= PANE_WIDTH,
    (past, was) => {
      if (past && was === false) runOnJS(haptics.impactLight)();
    },
  );
  return (
    <Pressable
      testID={testID}
      // Web: hidden panes stay out of the Tab order (keyboard users open the same actions
      // with Shift+F10 or the menu key); a mouse can still click a revealed pane.
      {...((Platform.OS === "web" ? { tabIndex: -1 } : null) as object)}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[styles.pane, { backgroundColor: pressed ? lip : face }]}
    >
      <Animated.View style={iconStyle}>
        <Ionicons testID={`${testID}-icon`} name={icon} size={22} color={ink} style={{ fontSize: 22 }} />
      </Animated.View>
      <Text numberOfLines={1} style={[type.caption, styles.paneLabel, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Pops a just-added row in from 0.9 and flashes it primarySoft for 600 ms (motion only). */
function useNewRowMotion(isNew: boolean) {
  const motion = useMotionEnabled();
  // Decided once at mount: the screen only marks a row new for the render it appears in.
  const [animate] = useState(isNew && motion);
  const [flash, setFlash] = useState(animate);
  const scale = useSharedValue(animate ? NEW_ROW_FROM : 1);
  const fade = useSharedValue(1);
  useEffect(() => {
    if (!animate) return;
    scale.set(withSpring(1, springs.pop));
    fade.set(withTiming(0, { duration: FLASH_MS }));
    const t = setTimeout(() => setFlash(false), FLASH_MS);
    return () => clearTimeout(t);
    // Runs once, when the row mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  return { animate, flash, scaleStyle, flashStyle };
}

installFocusRing();

type RowKeyEvent = { key?: string; shiftKey?: boolean; nativeEvent?: { key?: string; shiftKey?: boolean }; preventDefault?: () => void };

/** Shift+F10 or the ContextMenu key: the keyboard's "open the context menu". */
export function isContextMenuKey(e: { key?: string; shiftKey?: boolean }): boolean {
  return e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey === true);
}

export function TransactionRow({
  tx,
  onPress,
  onLongPress,
  onContextMenu,
  onChangeCategory,
  onDelete,
  isNew = false,
  category,
}: {
  tx: Transaction;
  onPress?: () => void;
  /** Opens the row's actions (PRD playful redesign UI-009a). */
  onLongPress?: () => void;
  /** Web right-click: opens the same actions instead of the browser menu. */
  onContextMenu?: () => void;
  /** Swipe right, or the screen-reader action: pick a category (PRD UI-009b). */
  onChangeCategory?: () => void;
  /** Swipe left, or the screen-reader action: delete. Never offered for bank rows. */
  onDelete?: () => void;
  /** True for a row that was not in the previous render: pops in and flashes. */
  isNew?: boolean;
  /** The row's category icon and colour, when the screen has them. */
  category?: { icon: string; color: string } | null;
}) {
  const c = useColors();
  const label = tx.isTransfer ? "Transfer" : (tx.categoryName ?? "Uncategorised");
  const uncategorised = !tx.isTransfer && tx.categoryName === null;
  const remove = tx.source === "bank" ? undefined : onDelete;
  const { animate, flash, scaleStyle, flashStyle } = useNewRowMotion(isNew);

  // A drag that opens or closes a pane must not also count as a tap on the row: web fires
  // a click after the mouse-up that ends the drag (sometimes after the pane has already
  // settled). A tap on an open row closes it instead of opening the transaction.
  const swipe = useRef<SwipeableMethods>(null);
  const gesture = useRef({ dragging: false, open: false, settledAt: 0 });
  const press = onPress
    ? () => {
        const g = gesture.current;
        if (g.dragging || Date.now() - g.settledAt < DRAG_CLICK_MS) {
          g.dragging = false;
          return;
        }
        if (g.open) {
          swipe.current?.close();
          return;
        }
        onPress();
      }
    : undefined;
  const settled = (open: boolean) => {
    gesture.current = { dragging: false, open, settledAt: Date.now() };
  };

  const actions = [
    onPress ? { name: "edit", label: "Edit", run: onPress } : null,
    onChangeCategory ? { name: "changeCategory", label: "Change category", run: onChangeCategory } : null,
    remove ? { name: "delete", label: "Delete", run: remove } : null,
  ].filter((a) => a !== null);
  const onAccessibilityAction = (e: AccessibilityActionEvent) => actions.find((a) => a.name === e.nativeEvent.actionName)?.run();

  const row = (
    <PressableScale
      testID="transaction-row"
      accessibilityRole="button"
      {...(actions.length
        ? { accessibilityActions: actions.map(({ name, label: l }) => ({ name, label: l })), onAccessibilityAction }
        : null)}
      onPress={press}
      onLongPress={onLongPress}
      {...(onContextMenu
        ? {
            onContextMenu: (e: { preventDefault?: () => void }) => {
              e.preventDefault?.();
              onContextMenu();
            },
            // Web keyboard path to the swipe actions (PRD UI-016): Shift+F10 or the menu key.
            onKeyDown: (e: RowKeyEvent) => {
              if (!isContextMenuKey(e.nativeEvent ?? e)) return;
              e.preventDefault?.();
              onContextMenu();
            },
          }
        : null)}
      {...({ dataSet: { focusring: "" } } as object)}
      scaleTo={0.99}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surface3 : "transparent" }]}
    >
      {flash ? (
        <Animated.View
          testID="row-flash"
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: c.primarySoft }, flashStyle]}
        />
      ) : null}
      <MerchantAvatar name={tx.description} isTransfer={tx.isTransfer} category={uncategorised ? null : (category ?? null)} />
      <View style={styles.left}>
        <Text testID="transaction-description" numberOfLines={1} ellipsizeMode="tail" style={[type.body, styles.description, { color: c.text }]}>
          {tx.description}
        </Text>
        <View style={styles.labelRow}>
          {uncategorised ? <View testID="uncategorised-dot" style={[styles.dot, { backgroundColor: c.transfer }]} /> : null}
          <Text testID="transaction-label" numberOfLines={1} style={[type.caption, { color: c.muted }]}>
            {label}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <AmountText testID="transaction-amount" amount={tx.amount} currency={tx.currency} isTransfer={tx.isTransfer} style={styles.amount} />
        {tx.baseAmount !== null && tx.baseAmount !== undefined && tx.baseCurrency ? (
          <Text testID="transaction-base-amount" numberOfLines={1} style={[type.caption, styles.tab, { color: c.muted }]}>
            ≈ {formatSignedMoney(tx.baseAmount, tx.baseCurrency)}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );

  const swipeable =
    onChangeCategory || remove ? (
      <ReanimatedSwipeable
        testID="swipeable-row"
        dragOffsetFromLeft={SWIPE_ACTIVE_OFFSET}
        dragOffsetFromRight={-SWIPE_ACTIVE_OFFSET}
        friction={1}
        overshootLeft={false}
        overshootRight={false}
        childrenContainerStyle={{ backgroundColor: c.surface }}
        ref={swipe}
        onSwipeableOpenStartDrag={() => {
          gesture.current.dragging = true;
        }}
        onSwipeableCloseStartDrag={() => {
          gesture.current.dragging = true;
        }}
        onSwipeableOpen={() => settled(true)}
        onSwipeableClose={() => settled(false)}
        renderLeftActions={
          onChangeCategory
            ? (_p: SharedValue<number>, translation: SharedValue<number>, methods: SwipeableMethods) => (
                <SwipePane
                  testID="swipe-category"
                  icon="pricetag"
                  label="Category"
                  face={c.primary}
                  lip={c.primaryLip}
                  ink={c.onPrimary}
                  side="left"
                  translation={translation}
                  onPress={() => {
                    methods.close();
                    onChangeCategory();
                  }}
                />
              )
            : undefined
        }
        renderRightActions={
          remove
            ? (_p: SharedValue<number>, translation: SharedValue<number>) => (
                <SwipePane
                  testID="swipe-delete"
                  icon="trash"
                  label="Delete"
                  face={c.dangerSolid}
                  lip={c.dangerLip}
                  ink={c.onDanger}
                  side="right"
                  translation={translation}
                  // No close(): the row unmounts at once, and closing a swipeable that is
                  // going away updates a gesture that no longer exists (web logs an error).
                  onPress={remove}
                />
              )
            : undefined
        }
      >
        {row}
      </ReanimatedSwipeable>
    ) : (
      row
    );

  return animate ? <Animated.View style={scaleStyle}>{swipeable}</Animated.View> : swipeable;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  left: { flex: 1, minWidth: 0, gap: 2 },
  description: { fontWeight: "500" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  right: { alignItems: "flex-end", flexShrink: 0, gap: 2 },
  amount: { fontSize: 15, lineHeight: 20, fontWeight: "600" },
  tab: { fontVariant: ["tabular-nums"] },
  pane: { width: 80, alignSelf: "stretch", alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 0 },
  paneLabel: { fontFamily: type.overline.fontFamily },
});
