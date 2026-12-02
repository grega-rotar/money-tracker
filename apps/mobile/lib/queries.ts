import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Account, AiStatus, BankConnection, Category, InsightsResponse, Streak, Summary, Transaction } from "./types";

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
export const TRANSACTION_DEPENDENT_KEYS = [["transactions"], ["transaction"], ["accounts"], ["summary"], ["budgets"], ["recurring"], ["insights"], ["streak"]];

export function useBankConnections() {
  return useQuery({
    queryKey: ["bank-connections"],
    queryFn: () => api<{ items: BankConnection[] }>("/bank/connections").then((r) => r.items),
  });
}

/**
 * Whether the AI features (Smart import, Insights) are on: `GET /ai/status` →
 * `enabled`. Pending, failed or `enabled: false` all mean "hide every AI entry point".
 */
export function useAiStatus() {
  const q = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api<AiStatus>("/ai/status"),
    staleTime: 5 * 60_000,
    retry: false,
  });
  return { ...q, available: q.data?.enabled === true, consented: q.data?.consented === true };
}

/** `POST /ai/consent`, then refresh everything that was blocked on it. */
export function useAiConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ consented: true }>("/ai/consent", { method: "POST" }),
    onSuccess: async () => {
      queryClient.setQueryData<AiStatus>(["ai-status"], (old) => (old ? { ...old, consented: true } : old));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ai-status"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
      ]);
    },
  });
}

/** Cached AI insights for a month. Polls every 2 s while the server is still writing them. */
export function useInsights(month: string, enabled = true) {
  return useQuery({
    queryKey: ["insights", { month }],
    queryFn: () => api<InsightsResponse>(`/insights?month=${month}`),
    enabled,
    retry: false,
    staleTime: 60_000,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 2000 : false),
  });
}

export function useSummary(month: string) {
  return useQuery({
    queryKey: ["summary", { month }],
    queryFn: () => api<Summary>(`/summary?month=${month}`),
    placeholderData: (prev) => prev,
  });
}

/** The device's IANA zone, for "today" on the server. Slashes stay readable in the query. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** The cache key of `useStreak()` on this device. */
export function streakQueryKey() {
  return ["streak", { tz: deviceTimeZone() }];
}

/** `GET /streak?tz=…`: the logging streak (PRD playful redesign UI-007). Decorative, so errors stay silent. */
export function useStreak() {
  const tz = deviceTimeZone();
  return useQuery({
    queryKey: streakQueryKey(),
    queryFn: () => api<Streak>(`/streak?tz=${encodeURIComponent(tz).replace(/%2F/gi, "/")}`),
    staleTime: 30_000,
  });
}
