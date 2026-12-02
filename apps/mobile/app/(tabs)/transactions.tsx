import { addMonths, formatDayHeader, formatMonth, isValidMonth, monthOf } from "@money/core";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Chips } from "../../components/Chips";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { TransactionRow } from "../../components/TransactionRow";
import { Button, Screen, TextField } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api, ApiError } from "../../lib/api";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useBankConnections, useCategories } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import type { Transaction } from "../../lib/types";

function groupByDate(items: Transaction[]): { date: string; items: Transaction[] }[] {
  const groups: { date: string; items: Transaction[] }[] = [];
  for (const t of items) {
    const last = groups.at(-1);
    if (last && last.date === t.date) last.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  }
  return groups;
}

export default function TransactionsScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ month?: string; category?: string; account?: string; q?: string }>();
  const month = isValidMonth(params.month) ? params.month : monthOf();
  const category = params.category || undefined;
  const account = params.account || undefined;
  const q = params.q || undefined;
  const categories = useCategories();
  const accounts = useAccounts();
  const banks = useBankConnections();
  const active = banks.data?.filter((b) => b.status === "active") ?? [];
  const queryClient = useQueryClient();
  const toast = useToast();
  const refresh = useMutation({
    mutationFn: async () => {
      let added = 0;
      for (const b of active) added += (await api<{ added: number }>(`/bank/connections/${b.id}/sync`, { method: "POST" })).added;
      return added;
    },
    onSuccess: async (added) => {
      await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      await queryClient.invalidateQueries({ queryKey: ["bank-connections"] });
      toast(added === 1 ? "1 new transaction" : `${added} new transactions`);
    },
    onError: async (e) => {
      await queryClient.invalidateQueries({ queryKey: ["bank-connections"] });
      toast(e instanceof ApiError ? e.message : "Couldn't refresh. Try again.");
    },
  });

  // The search box updates the URL (?q=) shortly after typing stops.
  const [search, setSearch] = useState(q ?? "");
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    // The URL changed from outside the box (Clear search, back navigation).
    setSyncedQ(q);
    setSearch(q ?? "");
  }
  useEffect(() => {
    const next = search.trim() || undefined;
    if (next === q) return;
    const t = setTimeout(() => router.setParams({ q: next }), 300);
    return () => clearTimeout(t);
  }, [search, q]);

  const query = useInfiniteQuery({
    queryKey: ["transactions", { month, category, account, q }],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ month });
      if (category) p.set("category", category);
      if (account) p.set("account", account);
      if (q) p.set("q", q);
      if (pageParam) p.set("cursor", pageParam);
      return api<{ items: Transaction[]; nextCursor: string | null }>(`/transactions?${p.toString()}`);
    },
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const add = () => router.push({ pathname: "/transaction/new", params: { month } });
  const setMonth = (m: string) => router.setParams({ month: m });
  const clearSearch = () => {
    setSearch("");
    router.setParams({ q: undefined });
  };
  const filtered = Boolean(category || account);

  return (
    <Screen refreshing={refresh.isPending} onRefresh={active.length ? () => refresh.mutate() : undefined}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonth(addMonths(month, -1))} hitSlop={10}>
          <Ionicons name="chevron-back" size={22} color={c.text} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {formatMonth(month)}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(addMonths(month, 1))} hitSlop={10}>
          <Ionicons name="chevron-forward" size={22} color={c.text} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {active.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            onPress={() => refresh.mutate()}
            disabled={refresh.isPending}
            style={[styles.add, { backgroundColor: c.surface }]}
          >
            <Ionicons name="refresh" size={22} color={c.primary} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add transaction"
          onPress={add}
          style={[styles.add, { backgroundColor: c.primary }]}
        >
          <Ionicons name="add" size={24} color={c.onPrimary} />
        </Pressable>
      </View>

      <TextField label="Search" value={search} onChangeText={setSearch} placeholder="Search descriptions" autoCapitalize="none" />
      {categories.data ? (
        <Chips
          label="Category"
          options={[{ value: "all", label: "All" }, ...categories.data.map((cat) => ({ value: cat.id, label: cat.name }))]}
          value={category ?? "all"}
          onChange={(v) => router.setParams({ category: v === "all" ? undefined : v })}
        />
      ) : null}
      {accounts.data && accounts.data.length > 1 ? (
        <Chips
          label="Account"
          options={[{ value: "all", label: "All" }, ...accounts.data.map((a) => ({ value: a.id, label: a.name }))]}
          value={account ?? "all"}
          onChange={(v) => router.setParams({ account: v === "all" ? undefined : v })}
        />
      ) : null}

      {query.isPending ? (
        <SkeletonRows />
      ) : query.isError ? (
        <InlineRetry what="transactions" onRetry={() => query.refetch()} />
      ) : items.length === 0 && q ? (
        <EmptyState message={`No transactions match "${q}"`} action="Clear search" onAction={clearSearch} />
      ) : items.length === 0 && filtered ? (
        <EmptyState
          message="No transactions match these filters"
          action="Clear filters"
          onAction={() => router.setParams({ category: undefined, account: undefined })}
        />
      ) : items.length === 0 ? (
        <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
      ) : (
        groupByDate(items).map((g) => (
          <View key={g.date} testID="transaction-group" style={{ gap: 4 }}>
            <Text testID="group-header" style={[styles.groupHeader, { color: c.muted }]}>
              {formatDayHeader(g.date)}
            </Text>
            <View style={[styles.list, { borderColor: c.border }]}>
              {g.items.map((t) => (
                <TransactionRow key={t.id} tx={t} onPress={() => router.push(`/transaction/${t.id}`)} />
              ))}
            </View>
          </View>
        ))
      )}
      {query.hasNextPage ? (
        <Button title="Load more" variant="secondary" onPress={() => query.fetchNextPage()} loading={query.isFetchingNextPage} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  title: { fontSize: 22, fontWeight: "700" },
  add: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  groupHeader: { fontSize: 13, fontWeight: "600", marginTop: 6 },
  list: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
});
