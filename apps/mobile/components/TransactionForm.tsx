import { parseAmount, toInputAmount } from "@money/core";
import { useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Switch, Text, View } from "react-native";
import type { Account, Category } from "../lib/types";
import { useColors } from "../lib/theme";
import { Chips } from "./Chips";
import { Button, ErrorText, TextField } from "./ui";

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

export function TransactionForm({
  accounts,
  categories,
  initial,
  defaultDate,
  bankLocked = false,
  submitError,
  offerMerchantRule = false,
  onSubmit,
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
  onSubmit: (values: TransactionFormValues) => Promise<void> | void;
}) {
  const c = useColors();
  const [accountId, setAccountId] = useState<string | null>(initial?.accountId ?? (accounts.length === 1 ? accounts[0]!.id : null));
  const account = accounts.find((a) => a.id === accountId) ?? null;
  const [expense, setExpense] = useState(initial?.amount === undefined ? true : initial.amount < 0);
  const [amountText, setAmountText] = useState(
    initial?.amount !== undefined && account ? toInputAmount(initial.amount, account.currency) : "",
  );
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applyToMerchant, setApplyToMerchant] = useState(true);
  const newCategory = categories.find((cat) => cat.id === categoryId) ?? null;
  const showRule = offerMerchantRule && newCategory !== null && categoryId !== (initial?.categoryId ?? null);
  const ruleLabel = newCategory ? `Always categorise "${description.trim() || initial?.description || ""}" as ${newCategory.name}` : "";

  async function submit() {
    setError(null);
    if (!account) return setError("Pick an account");
    const minor = parseAmount(amountText, account.currency);
    if (minor === null || minor === 0) return setError("Enter an amount");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Enter a valid date");
    if (!description.trim()) return setError("Enter a description");
    setSaving(true);
    try {
      await onSubmit({
        accountId: account.id,
        date,
        amount: expense ? -minor : minor,
        description: description.trim(),
        categoryId,
        note: note.trim() ? note.trim() : null,
        ...(showRule ? { applyToMerchant } : {}),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <TextField
        label="Amount"
        value={amountText}
        onChangeText={setAmountText}
        placeholder="0.00"
        keyboardType="decimal-pad"
        inputMode="decimal"
        editable={!bankLocked}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel="Expense"
          value={expense}
          onValueChange={setExpense}
          disabled={bankLocked}
        />
        <Text style={{ color: c.text, fontSize: 15 }}>{expense ? "Expense" : "Income"}</Text>
      </View>
      {bankLocked ? null : (
        <Chips
          label="Account"
          options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          value={accountId}
          onChange={setAccountId}
        />
      )}
      <Chips
        label="Category"
        options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
        value={categoryId}
        onChange={setCategoryId}
      />
      {showRule ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={ruleLabel}
          accessibilityState={{ checked: applyToMerchant }}
          onPress={() => setApplyToMerchant((v) => !v)}
          style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <Ionicons name={applyToMerchant ? "checkbox" : "square-outline"} size={22} color={c.primary} />
          <Text style={{ color: c.text, fontSize: 15, flexShrink: 1 }}>{ruleLabel}</Text>
        </Pressable>
      ) : null}
      <TextField label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" editable={!bankLocked} />
      <TextField label="Description" value={description} onChangeText={setDescription} maxLength={200} editable={!bankLocked} />
      <TextField label="Note" value={note} onChangeText={setNote} maxLength={500} />
      {error || submitError ? <ErrorText>{error ?? submitError}</ErrorText> : null}
      <Button title="Save" onPress={submit} loading={saving} />
    </View>
  );
}
