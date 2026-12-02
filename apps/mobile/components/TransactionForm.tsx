import Ionicons from "@expo/vector-icons/Ionicons";
import { parseAmount, toInputAmount, today } from "@money/core";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { haptics, useMotionEnabled } from "../lib/motion";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import type { Account, Category } from "../lib/types";
import { CategoryGrid } from "./CategoryGrid";
import { AccountPills, Pill } from "./Pill";
import { Button, ErrorText, MODAL_SAFE_TOP, Screen, TextField } from "./ui";

export interface TransactionFormValues {
  accountId: string;
  date: string;
  /** Signed minor units: negative for an expense. */
  amount: number;
  description: string;
  categoryId: string | null;
  note: string | null;
  /** "Always categorise <merchant> as <category>" was ticked. */
  applyToMerchant?: boolean;
}

function currencySymbol(currency: string): string {
  try {
    return new Intl.NumberFormat("en-IE", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

function yesterday(): string {
  const [y, m, d] = today().split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! - 1)).toISOString().slice(0, 10);
}

/** A 4 dp shake (3 cycles, 240 ms) when the form refuses to save. */
function Shake({ trigger, children }: { trigger: number; children: ReactNode }) {
  const motion = useMotionEnabled();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!motion || !trigger) return;
    const step = withTiming(4, { duration: 20 });
    x.value = withSequence(step, withTiming(-4, { duration: 40 }), withTiming(4, { duration: 40 }), withTiming(-4, { duration: 40 }), withTiming(4, { duration: 40 }), withTiming(0, { duration: 60 }));
  }, [trigger, motion, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Animated.View style={motion ? style : null}>{children}</Animated.View>;
}

/**
 * Add or edit one transaction: type, amount, category (one tap), description, account,
 * date and note, with Save in a sticky footer. Renders its own screen.
 */
export function TransactionForm({
  accounts,
  categories,
  initial,
  defaultDate,
  bankLocked = false,
  submitError,
  offerMerchantRule = false,
  onSubmit,
  header,
  top,
  bottom,
}: {
  accounts: Account[];
  categories: Category[];
  initial?: Partial<TransactionFormValues>;
  defaultDate: string;
  /** Bank transactions: only category and note can change. */
  bankLocked?: boolean;
  submitError?: string | null;
  /** Editing: offer to turn a category change into a merchant rule. */
  offerMerchantRule?: boolean;
  /** Resolve to `false` when the save failed: no success haptic then. */
  onSubmit: (values: TransactionFormValues) => Promise<boolean | void> | boolean | void;
  /** Sticky header (the sheet header). */
  header?: ReactNode;
  /** Content above the fields (detail hero). */
  top?: ReactNode;
  /** Content below the fields (Delete). */
  bottom?: ReactNode;
}) {
  const c = useColors();
  const [accountId, setAccountId] = useState<string | null>(initial?.accountId ?? (accounts.length === 1 ? accounts[0]!.id : null));
  const account = accounts.find((a) => a.id === accountId) ?? null;
  const [expense, setExpense] = useState(initial?.amount === undefined ? true : initial.amount < 0);
  const [amountText, setAmountText] = useState(
    initial?.amount !== undefined && account ? toInputAmount(initial.amount, account.currency) : "",
  );
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [pickDate, setPickDate] = useState(false);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [showNote, setShowNote] = useState(Boolean(initial?.note));
  const [error, setError] = useState<string | null>(null);
  const [shakes, setShakes] = useState(0);
  const [saving, setSaving] = useState(false);
  const [applyToMerchant, setApplyToMerchant] = useState(true);
  const newCategory = categories.find((cat) => cat.id === categoryId) ?? null;
  const showRule = offerMerchantRule && newCategory !== null && categoryId !== (initial?.categoryId ?? null);
  const ruleLabel = newCategory ? `Always categorise "${description.trim() || initial?.description || ""}" as ${newCategory.name}` : "";
  const todayDate = today();
  const yesterdayDate = yesterday();
  const dateMode = pickDate ? "pick" : date === todayDate ? "today" : date === yesterdayDate ? "yesterday" : "pick";

  function fail(message: string) {
    setError(message);
    setShakes((n) => n + 1);
    haptics.error();
  }

  async function submit() {
    setError(null);
    if (!account) return fail("Pick an account");
    const minor = parseAmount(amountText, account.currency);
    if (minor === null || minor === 0) return fail("Enter an amount");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Enter a valid date");
    if (!description.trim()) return fail("Enter a description");
    setSaving(true);
    try {
      const saved = await onSubmit({
        accountId: account.id,
        date,
        amount: expense ? -minor : minor,
        description: description.trim(),
        categoryId,
        note: note.trim() ? note.trim() : null,
        ...(showRule ? { applyToMerchant } : {}),
      });
      if (saved !== false) haptics.success();
    } finally {
      setSaving(false);
    }
  }

  const shownError = error ?? submitError;

  return (
    <Screen
      header={header}
      safeTop={header ? MODAL_SAFE_TOP : false}
      footer={
        <>
          {shownError ? (
            <Shake trigger={shakes}>
              <ErrorText>{shownError}</ErrorText>
            </Shake>
          ) : null}
          <Button title="Save" onPress={submit} loading={saving} />
        </>
      }
    >
      {top}
      {bankLocked ? null : (
        <>
          <View style={[styles.typeRow, { backgroundColor: c.surface2 }]}>
            <Ionicons
              testID="type-icon"
              name={expense ? "arrow-up-circle" : "arrow-down-circle"}
              size={22}
              color={expense ? c.danger : c.income}
              accessible={false}
            />
            <Text maxFontSizeMultiplier={type.headline.maxFontSizeMultiplier} style={[type.headline, { color: c.text, flex: 1 }]}>
              {expense ? "Expense" : "Income"}
            </Text>
            {/* Locked by ui-v2 §1.1 and PRD UI-010: danger track for Expense, income for Income. */}
            <Switch
              accessibilityRole="switch"
              accessibilityLabel="Expense"
              value={expense}
              onValueChange={setExpense}
              trackColor={{ true: c.danger, false: c.income }}
              thumbColor={c.onPrimary}
              {...(Platform.OS === "web" ? ({ activeThumbColor: c.onPrimary } as object) : {})}
            />
          </View>
          <TextField
            label="Amount"
            variant="amount"
            prefix={`${expense ? "−" : "+"}${account ? currencySymbol(account.currency) : ""}`}
            value={amountText}
            onChangeText={setAmountText}
            placeholder="0.00"
            keyboardType="decimal-pad"
            inputMode="decimal"
            autoFocus={!initial}
          />
        </>
      )}
      <CategoryGrid categories={categories} value={categoryId} onChange={setCategoryId} />
      {showRule ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={ruleLabel}
          accessibilityState={{ checked: applyToMerchant }}
          onPress={() => setApplyToMerchant((v) => !v)}
          style={[styles.rule, { backgroundColor: c.surface2 }]}
        >
          <Ionicons name={applyToMerchant ? "checkbox" : "square-outline"} size={24} color={c.primary} />
          <Text style={[type.callout, { color: c.text, flexShrink: 1 }]}>{ruleLabel}</Text>
        </Pressable>
      ) : null}
      {bankLocked ? null : (
        <>
          <TextField label="Description" value={description} onChangeText={setDescription} maxLength={200} placeholder="e.g. Coffee" />
          {accounts.length > 1 ? <AccountPills accounts={accounts} value={accountId} onChange={setAccountId} /> : null}
          <View style={{ gap: 8 }}>
            <Text style={[type.caption, { color: c.muted }]}>When</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="When" style={styles.pills}>
              <Pill
                label="Today"
                selected={dateMode === "today"}
                onPress={() => {
                  setPickDate(false);
                  setDate(todayDate);
                }}
              />
              <Pill
                label="Yesterday"
                selected={dateMode === "yesterday"}
                onPress={() => {
                  setPickDate(false);
                  setDate(yesterdayDate);
                }}
              />
              <Pill label="Pick…" selected={dateMode === "pick"} onPress={() => setPickDate(true)} />
            </View>
            {/* Stays mounted (so its label is always queryable); shown for Pick…. */}
            <View style={dateMode === "pick" ? null : styles.collapsed}>
              <TextField label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" icon="calendar-outline" />
            </View>
          </View>
        </>
      )}
      {showNote || bankLocked ? (
        <TextField label="Note" value={note} onChangeText={setNote} maxLength={500} placeholder="Optional" multiline />
      ) : (
        <View style={{ alignSelf: "flex-start" }}>
          <Button title="Add a note" variant="ghost" icon="create-outline" size="sm" fullWidth={false} onPress={() => setShowNote(true)} />
        </View>
      )}
      {bottom}
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, borderRadius: radius.lg, paddingHorizontal: 16 },
  rule: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.lg, padding: 14 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  collapsed: { display: "none" },
});
