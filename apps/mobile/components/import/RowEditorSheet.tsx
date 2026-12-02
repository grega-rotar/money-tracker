import Ionicons from "@expo/vector-icons/Ionicons";
import { DESCRIPTION_MAX, isValidIsoDate, parseAmount, toInputAmount } from "@money/core";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { confidenceOf, merchantKey, type ReviewRow } from "../../lib/smart-import";
import { useColors } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";
import type { Account, Category } from "../../lib/types";
import { BottomSheet } from "../BottomSheet";
import { CategoryGrid } from "../CategoryGrid";
import { AccountPills } from "../Pill";
import { Button, ErrorText, TextField } from "../ui";

/** Edits one Smart import row locally (nothing is saved until the import is confirmed). */
export function RowEditorSheet({
  row,
  categories,
  accounts,
  onClose,
  onSave,
}: {
  row: ReviewRow | null;
  categories: Category[];
  accounts: Account[];
  onClose: () => void;
  onSave: (row: ReviewRow) => void;
}) {
  if (!row) return null;
  return <Editor key={row.i} row={row} categories={categories} accounts={accounts} onClose={onClose} onSave={onSave} />;
}

function Editor({
  row,
  categories,
  accounts,
  onClose,
  onSave,
}: {
  row: ReviewRow;
  categories: Category[];
  accounts: Account[];
  onClose: () => void;
  onSave: (row: ReviewRow) => void;
}) {
  const c = useColors();
  const [expense, setExpense] = useState(row.amount < 0);
  const [amount, setAmount] = useState(toInputAmount(row.amount, row.currency));
  const [description, setDescription] = useState(row.description);
  const [date, setDate] = useState(row.date);
  const [categoryId, setCategoryId] = useState<string | null>(row.categoryId);
  const [accountId, setAccountId] = useState<string | null>(row.accountId);
  const [learn, setLearn] = useState(row.learn);
  const [error, setError] = useState<string | null>(null);
  const fitting = accounts.filter((a) => a.currency === row.currency);
  const category = categories.find((cat) => cat.id === categoryId);
  const merchant = row.merchant || row.description;

  function done() {
    const minor = parseAmount(amount, row.currency);
    if (minor === null || minor === 0) return setError("Enter an amount");
    if (!isValidIsoDate(date)) return setError("Enter a valid date");
    if (!description.trim()) return setError("Enter a description");
    const signed = expense ? -Math.abs(minor) : Math.abs(minor);
    const changed =
      signed !== row.amount ||
      date !== row.date ||
      description.trim() !== row.description ||
      categoryId !== row.categoryId ||
      accountId !== row.accountId;
    onSave({
      ...row,
      amount: signed,
      date,
      description: description.trim(),
      categoryId,
      // A category the user chose is no longer an AI suggestion (client-only, not sent).
      categorySource: categoryId !== row.categoryId ? null : row.categorySource,
      accountId,
      learn: Boolean(learn && categoryId),
      edited: row.edited || changed,
    });
  }

  const reason =
    row.duplicate === "exact"
      ? "You already have this transaction. It stays out unless you tick it."
      : row.duplicate === "likely"
        ? "This looks like a transaction you already have."
        : !row.edited && confidenceOf(row.confidence) === "low"
          ? "Claude wasn't sure about this one. Check the amount, date and category."
          : null;

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title="Check transaction"
      testID="row-editor"
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button title="Done" onPress={done} />
        </>
      }
    >
      {reason ? (
        <View style={[styles.reason, { backgroundColor: c.warningSoft }]}>
          <Ionicons name="information-circle" size={18} color={c.warning} />
          <Text style={[type.callout, { color: c.text, flex: 1, fontWeight: "400" }]}>{reason}</Text>
        </View>
      ) : null}
      <View style={[styles.typeRow, { backgroundColor: c.surface2 }]}>
        <Text style={[type.body, { color: c.text, flex: 1, fontWeight: "600" }]}>{expense ? "Expense" : "Income"}</Text>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel="Expense"
          value={expense}
          onValueChange={setExpense}
          trackColor={{ true: c.primary, false: c.income }}
          thumbColor={c.onPrimary}
          {...(Platform.OS === "web" ? ({ activeThumbColor: c.onPrimary } as object) : {})}
        />
      </View>
      <TextField
        label="Amount"
        variant="amount"
        prefix={`${expense ? "−" : "+"}${row.currency} `}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        inputMode="decimal"
      />
      <TextField label="Description" value={description} onChangeText={setDescription} maxLength={DESCRIPTION_MAX} />
      <TextField label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" />
      <CategoryGrid categories={categories} value={categoryId} onChange={setCategoryId} />
      {category && merchantKey(row) ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Always use ${category.name} for ${merchant}`}
          accessibilityState={{ checked: learn }}
          onPress={() => setLearn((v) => !v)}
          style={[styles.learn, { backgroundColor: c.surface2 }]}
        >
          <Ionicons name={learn ? "checkbox" : "square-outline"} size={22} color={learn ? c.primary : c.muted} />
          <Text style={[type.body, { color: c.text, flex: 1 }]}>{`Always use ${category.name} for ${merchant}`}</Text>
        </Pressable>
      ) : null}
      {fitting.length > 1 || !accountId ? (
        fitting.length ? (
          <AccountPills accounts={fitting} value={accountId} onChange={setAccountId} />
        ) : (
          <Text style={[type.callout, { color: c.danger }]}>{`You have no ${row.currency} account. Add one first, or leave this row out.`}</Text>
        )
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  reason: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.md, alignItems: "flex-start" },
  typeRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 52, borderRadius: radius.lg },
  learn: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg },
});
