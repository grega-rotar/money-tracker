import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { TransactionForm, type TransactionFormValues } from "../../components/TransactionForm";
import { TransferNote } from "../../components/TransferNote";
import { Body, Button, Heading, Screen } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useCategories, useTransaction } from "../../lib/queries";
import type { Transaction } from "../../lib/types";

export default function EditTransactionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const tx = useTransaction(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const [error, setError] = useState<string | null>(null);

  const refresh = () => Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  const onError = (e: Error) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");

  const update = useMutation({
    mutationFn: (body: Partial<TransactionFormValues>) => api<Transaction>(`/transactions/${id}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await refresh();
      toast("Transaction saved");
      router.back();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => api<void>(`/transactions/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      toast("Transaction deleted");
      router.back();
    },
    onError,
  });

  if (tx.isPending || accounts.isPending || categories.isPending) {
    return (
      <Screen>
        <SkeletonRows count={4} />
      </Screen>
    );
  }
  if (tx.isError || accounts.isError || categories.isError) {
    return (
      <Screen>
        <InlineRetry what="the transaction" onRetry={() => (tx.refetch(), accounts.refetch(), categories.refetch())} />
      </Screen>
    );
  }

  const t = tx.data;
  const bank = t.source === "bank";

  function save(v: TransactionFormValues) {
    setError(null);
    const body: Partial<TransactionFormValues> = {};
    if (v.categoryId !== t.categoryId) body.categoryId = v.categoryId;
    if (v.applyToMerchant !== undefined) body.applyToMerchant = v.applyToMerchant;
    if (v.note !== t.note) body.note = v.note;
    if (!bank) {
      if (v.amount !== t.amount) body.amount = v.amount;
      if (v.date !== t.date) body.date = v.date;
      if (v.description !== t.description) body.description = v.description;
    }
    return update.mutateAsync(body).then(
      () => undefined,
      () => undefined,
    );
  }

  return (
    <Screen>
      <Heading>Edit transaction</Heading>
      <TransferNote tx={t} />
      {bank ? <Body muted>From your bank: only the category and note can change.</Body> : null}
      <TransactionForm
        accounts={accounts.data}
        categories={categories.data}
        defaultDate={t.date}
        initial={t}
        bankLocked={bank}
        offerMerchantRule
        submitError={error}
        onSubmit={save}
      />
      {bank ? null : <Button title="Delete" variant="danger" onPress={() => remove.mutate()} loading={remove.isPending} />}
    </Screen>
  );
}
