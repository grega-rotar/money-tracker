import { budgetHealth, formatMoney, isValidMonth, monthOf, monthPace, parseAmount, sortByHealth, today, toInputAmount } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BalanceHeader } from "../../components/BalanceHeader";
import { BottomSheet } from "../../components/BottomSheet";
import { Clink } from "../../components/brand/Clink";
import { BudgetRow } from "../../components/BudgetRow";
import { CategoryGrid } from "../../components/CategoryGrid";
import { MonthSwitcher } from "../../components/MonthSwitcher";
import { FadeIn } from "../../components/motion";
import { ProgressBar } from "../../components/ProgressBar";
import { EmptyState, InlineRetry, SkeletonBlock, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { Button, ErrorText, ListGroup, Screen, SectionLabel, TextField } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { haptics } from "../../lib/motion";
import { useCategories } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { radius, space, type } from "../../lib/tokens";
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
  const currency = budgets.data?.currency ?? "EUR";

  const save = useMutation({
    mutationFn: (body: { categoryId: string; amount: number; fromMonth: string }) =>
      api("/budgets", { method: "PUT", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["budgets"] });
      haptics.success();
      setEditing(false);
      setAmount("");
      setCategoryId(null);
      toast("Budget saved");
    },
    onError: (e) => {
      haptics.error();
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    },
  });

  function open(line?: BudgetLine) {
    setError(null);
    setCategoryId(line?.categoryId ?? null);
    setAmount(line ? toInputAmount(line.budget, currency) : "");
    setEditing(true);
  }

  function fail(message: string) {
    haptics.error();
    setError(message);
  }

  function submit() {
    setError(null);
    if (!categoryId) return fail("Pick a category");
    const minor = parseAmount(amount, currency);
    if (minor === null || minor <= 0) return fail("Budget must be greater than 0");
    save.mutate({ categoryId, amount: minor, fromMonth: month });
  }

  const pickable = (categories.data ?? []).filter((cat) => cat.name !== "Income");
  const icons = Object.fromEntries((categories.data ?? []).map((cat) => [cat.id, cat.icon]));
  const items = budgets.data?.items ?? [];
  const totalBudget = items.reduce((s, b) => s + b.budget, 0);
  const totalSpent = items.reduce((s, b) => s + b.spent, 0);
  const left = totalBudget - totalSpent;
  const totalPercent = totalBudget ? Math.round((totalSpent / totalBudget) * 100) : 0;
  const totalStatus = left < 0 ? "over" : totalPercent >= 80 ? "warning" : "ok";
  // Health against the month's pace (past months: the whole month); the tick only in the current month.
  const now = today();
  const pace = monthPace(month, now);
  const isCurrent = month === now.slice(0, 7);
  const firstOver = sortByHealth(items.map((b) => ({ ...b, ...pace }))).find((b) => budgetHealth(b) === "over");

  return (
    <Screen>
      <MonthSwitcher month={month} onChange={(m) => router.setParams({ month: m })} />
      {budgets.isPending ? (
        <View style={{ gap: 16 }}>
          <SkeletonBlock height={110} />
          <SkeletonRows count={3} />
        </View>
      ) : budgets.isError ? (
        <InlineRetry what="budgets" onRetry={() => budgets.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          message="No budgets yet"
          hint="Pick a category and how much you want to spend on it each month."
          action="Set a budget"
          onAction={() => open()}
        />
      ) : (
        <>
          <FadeIn>
            <BalanceHeader
              overline="Total budget"
              value={Math.abs(left)}
              currency={budgets.data.currency}
              suffix={left < 0 ? " over" : " left"}
              color={left < 0 ? c.danger : undefined}
            >
              <ProgressBar percent={totalPercent} status={totalStatus} label={`Total budget ${totalPercent}%`} />
            </BalanceHeader>
          </FadeIn>
          {firstOver ? (
            <FadeIn>
              <View testID="budget-worried" style={[styles.worried, { backgroundColor: c.dangerSoft }]}>
                <Clink mood="worried" size={56} />
                <Text style={[type.callout, styles.worriedText, { color: c.text }]}>
                  {`${firstOver.name} is ${formatMoney(firstOver.spent - firstOver.budget, budgets.data.currency)} over.`}
                </Text>
              </View>
            </FadeIn>
          ) : null}
          <SectionLabel>By category</SectionLabel>
          <ListGroup inset={64}>
            {items.map((b, i) => (
              <FadeIn key={b.categoryId} index={i}>
                <BudgetRow
                  line={b}
                  currency={budgets.data.currency}
                  icon={icons[b.categoryId]}
                  index={i}
                  pace={pace}
                  paceTick={isCurrent}
                  onPress={() => open(b)}
                />
              </FadeIn>
            ))}
          </ListGroup>
          <Button testID="budgets-set-button" title="Set a budget" variant="secondary" icon="add" onPress={() => open()} />
        </>
      )}
      <BottomSheet
        visible={editing}
        onClose={() => setEditing(false)}
        title="Set a budget"
        footer={
          categoryId ? (
            <>
              {error ? <ErrorText>{error}</ErrorText> : null}
              <Button title="Save budget" onPress={submit} loading={save.isPending} />
            </>
          ) : error ? (
            <ErrorText>{error}</ErrorText>
          ) : null
        }
      >
        <CategoryGrid categories={pickable} value={categoryId} onChange={setCategoryId} />
        {categoryId ? (
          <FadeIn>
            <TextField
              label="Monthly budget"
              variant="amount"
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
              keyboardType="decimal-pad"
              inputMode="decimal"
              onSubmitEditing={submit}
            />
          </FadeIn>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  worried: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.lg },
  worriedText: { flex: 1, minWidth: 0 },
});
