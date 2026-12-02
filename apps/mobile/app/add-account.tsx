import { COMMON_CURRENCIES, isKnownCurrency, parseAmount } from "@money/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Chips } from "../components/Chips";
import { useToast } from "../components/Toast";
import { Button, ErrorText, MODAL_SAFE_TOP, Screen, SheetHeader, TextField } from "../components/ui";
import { api, ApiError } from "../lib/api";
import type { Account } from "../lib/types";

export default function AddAccountScreen() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<string>("EUR");
  const [opening, setOpening] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (body: { name: string; currency: string; openingBalance: number }) =>
      api<Account>("/accounts", { method: "POST", body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
      toast("Account added");
      router.back();
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });

  function submit() {
    setError(null);
    if (!name.trim()) return setError("Name is required");
    if (!isKnownCurrency(currency)) return setError("Unknown currency");
    const minor = opening.trim() === "" ? 0 : parseAmount(opening, currency);
    if (minor === null) return setError("Enter a valid opening balance");
    save.mutate({ name: name.trim(), currency, openingBalance: minor });
  }

  return (
    <Screen
      safeTop={MODAL_SAFE_TOP}
      header={<SheetHeader title="Add account" onClose={() => router.back()} />}
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button title="Save" onPress={submit} loading={save.isPending} />
          <Button title="Cancel" variant="ghost" onPress={() => router.back()} />
        </>
      }
    >
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Revolut EUR" maxLength={60} />
      <Chips
        label="Currency"
        options={COMMON_CURRENCIES.map((c) => ({ value: c, label: c }))}
        value={currency}
        onChange={setCurrency}
      />
      <TextField
        label="Opening balance"
        variant="amount"
        value={opening}
        onChangeText={setOpening}
        placeholder="0.00"
        keyboardType="decimal-pad"
        inputMode="decimal"
        onSubmitEditing={submit}
      />
    </Screen>
  );
}
