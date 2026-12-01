import Ionicons from "@expo/vector-icons/Ionicons";
import { addMonths, formatMonth, isValidMonth, monthOf, parseAmount } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BudgetRow } from "../../components/BudgetRow";
import { Chips } from "../../components/Chips";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { Button, ErrorText, Screen, TextField } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useCategories } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import type { BudgetLine } from "../../lib/types";

export default function BudgetsScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isValidMonth(params.month) ? params.month : monthOf();
  const budgets = useQuery({
    queryKey: ["budgets", { month }],
    queryFn: () => api<{ currency: string; items: BudgetLine[] }>(`/budgets?month=${month}`),
  });
  const categories = useCategories();
  const [editing, setEditing] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: { categoryId: string; amount: number; fromMonth: string }) =>
      api("/budgets", { method: "PUT", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["budgets"] });
      setEditing(false);
      setAmount("");
      setCategoryId(null);
      toast("Budget saved");
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });

  function submit() {
    setError(null);
    if (!categoryId) return setError("Pick a category");
    const minor = parseAmount(amount, budgets.data?.currency ?? "EUR");
    if (minor === null || minor <= 0) return setError("Budget must be greater than 0");
    save.mutate({ categoryId, amount: minor, fromMonth: month });
  }

  const form = (
    <View style={[styles.card, { borderColor: c.border }]}>
      {categories.data ? (
        <Chips
          label="Category"
          options={categories.data.filter((cat) => cat.name !== "Income").map((cat) => ({ value: cat.id, label: cat.name }))}
          value={categoryId}
          onChange={setCategoryId}
        />
      ) : null}
      <TextField label="Monthly budget" value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" inputMode="decimal" onSubmitEditing={submit} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title="Save budget" onPress={submit} loading={save.isPending} />
    </View>
  );

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => router.setParams({ month: addMonths(month, -1) })} hitSlop={10}>
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {formatMonth(month)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => router.setParams({ month: addMonths(month, 1) })} hitSlop={10}>
          <Ionicons name="chevron-forward" size={22} color={c.text} />
        </Pressable>
      </View>
      {budgets.isPending ? (
        <SkeletonRows count={3} />
      ) : budgets.isError ? (
        <InlineRetry what="budgets" onRetry={() => budgets.refetch()} />
      ) : budgets.data.items.length === 0 && !editing ? (
        <EmptyState message="No budgets yet" action="Set a budget" onAction={() => setEditing(true)} />
      ) : (
        <>
          {budgets.data.items.length ? (
            <View style={[styles.list, { borderColor: c.border }]}>
              {budgets.data.items.map((b) => (
                <BudgetRow key={b.categoryId} line={b} currency={budgets.data.currency} />
              ))}
            </View>
          ) : null}
          {editing ? form : <Button title="Set a budget" variant="secondary" onPress={() => setEditing(true)} />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 22, fontWeight: "700" },
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
});
