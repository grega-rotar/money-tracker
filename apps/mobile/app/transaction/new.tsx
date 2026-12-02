import { crossedMilestone, isValidMonth, monthOf, today } from "@money/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { TransactionForm, type TransactionFormValues } from "../../components/TransactionForm";
import { MODAL_SAFE_TOP, Screen, SheetHeader } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { celebrate, streakCelebration } from "../../lib/celebrate";
import { streakQueryKey, TRANSACTION_DEPENDENT_KEYS, useAccounts, useCategories, useStreak } from "../../lib/queries";
import type { Streak, Transaction } from "../../lib/types";

export default function NewTransactionScreen() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const categories = useCategories();
  // Loaded up front so a save that lands on a streak milestone can be celebrated (PRD FR-10).
  const streak = useStreak();
  const [error, setError] = useState<string | null>(null);
  // Today when adding to the current month, otherwise the first day of the month shown.
  const defaultDate = isValidMonth(month) && month !== monthOf() ? `${month}-01` : today();
  const header = <SheetHeader title="Add transaction" onClose={() => router.back()} />;

  const create = useMutation({
    mutationFn: (v: TransactionFormValues) => api<Transaction>("/transactions", { method: "POST", body: v }),
    onMutate: () => ({ before: streak.data }),
    onSuccess: async (_tx, _v, context) => {
      await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      toast({ message: "Transaction added", tone: "success" });
      const after = queryClient.getQueryData<Streak>(streakQueryKey());
      const milestone = context?.before && after ? crossedMilestone(context.before.current, after.current) : null;
      if (milestone !== null) celebrate(streakCelebration(milestone));
      router.back();
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });

  if (accounts.isPending || categories.isPending || accounts.isError || categories.isError) {
    return (
      <Screen header={header} safeTop={MODAL_SAFE_TOP}>
        {accounts.isError || categories.isError ? (
          <InlineRetry what="accounts" onRetry={() => (accounts.refetch(), categories.refetch())} />
        ) : (
          <SkeletonRows count={4} />
        )}
      </Screen>
    );
  }

  return (
    <TransactionForm
      header={header}
      accounts={accounts.data}
      categories={categories.data}
      defaultDate={defaultDate}
      submitError={error}
      onSubmit={async (v) => {
        setError(null);
        // false: the save failed, so the form plays no success haptic.
        return create.mutateAsync(v).then(
          () => true,
          () => false,
        );
      }}
    />
  );
}
