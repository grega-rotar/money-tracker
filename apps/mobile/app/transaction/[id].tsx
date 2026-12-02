import Ionicons from "@expo/vector-icons/Ionicons";
import { formatDayHeader } from "@money/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AmountText } from "../../components/AmountText";
import { BottomSheet } from "../../components/BottomSheet";
import { MerchantAvatar } from "../../components/MerchantAvatar";
import { FadeIn } from "../../components/motion";
import { InlineRetry, SkeletonRows } from "../../components/States";
import { useToast } from "../../components/Toast";
import { TransactionForm, type TransactionFormValues } from "../../components/TransactionForm";
import { TransferNote } from "../../components/TransferNote";
import { Body, Button, MODAL_SAFE_TOP, Screen, SheetHeader } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useCategories, useTransaction } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";
import type { Transaction } from "../../lib/types";

export default function EditTransactionScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const toast = useToast();
  const tx = useTransaction(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const header = <SheetHeader title="Edit transaction" onClose={() => router.back()} />;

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
      setConfirming(false);
      await refresh();
      toast("Transaction deleted");
      router.back();
    },
    onError: (e) => {
      setConfirming(false);
      onError(e);
    },
  });

  if (tx.isPending || accounts.isPending || categories.isPending) {
    return (
      <Screen header={header} safeTop={MODAL_SAFE_TOP}>
        <SkeletonRows count={4} />
      </Screen>
    );
  }
  if (tx.isError || accounts.isError || categories.isError) {
    return (
      <Screen header={header} safeTop={MODAL_SAFE_TOP}>
        <InlineRetry what="the transaction" onRetry={() => (tx.refetch(), accounts.refetch(), categories.refetch())} />
      </Screen>
    );
  }

  const t = tx.data;
  const bank = t.source === "bank";
  const category = categories.data.find((cat) => cat.id === t.categoryId);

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

  const hero = (
    <FadeIn style={styles.hero}>
      <MerchantAvatar
        name={t.description}
        size={56}
        isTransfer={t.isTransfer}
        category={category ? { icon: category.icon, color: category.color } : null}
      />
      <Text style={[type.headline, { color: c.text, textAlign: "center" }]} numberOfLines={2}>
        {t.description}
      </Text>
      <AmountText amount={t.amount} currency={t.currency} isTransfer={t.isTransfer} style={type.displaySm} />
      <Text style={[type.caption, { color: c.muted }]}>{`${formatDayHeader(t.date)} · ${t.accountName}`}</Text>
      {t.isTransfer ? (
        <View style={[styles.transfer, { backgroundColor: c.surface2 }]}>
          <Ionicons name="swap-horizontal" size={14} color={c.transfer} />
          <TransferNote tx={t} />
        </View>
      ) : null}
      {bank ? (
        <View style={[styles.info, { backgroundColor: c.primarySoft }]}>
          <Ionicons name="information-circle" size={20} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Body>From your bank: only the category and note can change.</Body>
          </View>
        </View>
      ) : null}
    </FadeIn>
  );

  return (
    <>
      <TransactionForm
        header={header}
        top={hero}
        accounts={accounts.data}
        categories={categories.data}
        defaultDate={t.date}
        initial={t}
        bankLocked={bank}
        offerMerchantRule
        submitError={error}
        onSubmit={save}
        bottom={bank ? null : <Button title="Delete" variant="danger" icon="trash-outline" onPress={() => setConfirming(true)} />}
      />
      <BottomSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title="Delete this transaction?"
        footer={
          <>
            <Button title="Delete" variant="dangerSolid" onPress={() => remove.mutate()} loading={remove.isPending} />
            <Button title="Cancel" variant="ghost" onPress={() => setConfirming(false)} />
          </>
        }
      >
        <Body muted>{`${t.description} will be removed from your history. This can't be undone.`}</Body>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 6, paddingVertical: 8 },
  transfer: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, marginTop: 4 },
  info: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: radius.lg, marginTop: 12, alignSelf: "stretch" },
});
