import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Account, BankConnection, Category, Transaction } from "./types";

export function useAccounts() {
  return useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<{ items: Account[] }>("/accounts").then((r) => r.items),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: Category[] }>("/categories").then((r) => r.items),
  });
}

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: ["transaction", id],
    queryFn: () => api<Transaction>(`/transactions/${id}`),
    enabled: Boolean(id),
  });
}

/** Query keys whose data changes when a transaction is added, edited or deleted. */
export const TRANSACTION_DEPENDENT_KEYS = [["transactions"], ["transaction"], ["accounts"], ["summary"], ["budgets"], ["recurring"]];

export function useBankConnections() {
  return useQuery({
    queryKey: ["bank-connections"],
    queryFn: () => api<{ items: BankConnection[] }>("/bank/connections").then((r) => r.items),
  });
}
