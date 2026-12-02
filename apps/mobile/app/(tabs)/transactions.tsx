import { formatDayHeader, formatMoney, formatMonth, isValidMonth, monthOf } from "@money/core";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Fab } from "../../components/Fab";
import { MonthSwitcher } from "../../components/MonthSwitcher";
import { FadeIn } from "../../components/motion";
import { AccountPills, CategoryFilterBar } from "../../components/Pill";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { TransactionRow } from "../../components/TransactionRow";
import { Button, IconButton, LinkText, ListGroup, Screen, TextField } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api, ApiError } from "../../lib/api";
import { TRANSACTION_DEPENDENT_KEYS, useAccounts, useBankConnections, useCategories } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";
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
  const categoryById = new Map((categories.data ?? []).map((cat) => [cat.id, cat]));
  const accountName = accounts.data?.find((a) => a.id === account)?.name;
  const filterName = [category ? categoryById.get(category)?.name : null, account ? accountName : null].filter(Boolean).join(" · ");
  const currencies = new Set(items.map((t) => t.currency));
  const filterTotal =
    !query.hasNextPage && currencies.size === 1 ? ` · ${formatMoney(Math.abs(items.reduce((s, t) => s + t.amount, 0)), items[0]!.currency)}` : "";
  const emptyAdd = !query.isPending && !query.isError && items.length === 0 && !q && !filtered;

  // M16: the FAB slides away while scrolling down and comes back on scroll up.
  const [fabHidden, setFabHidden] = useState(false);
  const lastY = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (Math.abs(y - lastY.current) < 8) return;
    setFabHidden(y > lastY.current && y > 80);
    lastY.current = y;
  };
  let rowIndex = 0;

  return (
    <Screen
      refreshing={refresh.isPending}
      onRefresh={active.length ? () => refresh.mutate() : undefined}
      onScroll={onScroll}
      fab={emptyAdd ? null : <Fab accessibilityLabel="Add transaction" onPress={add} hidden={fabHidden} />}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <MonthSwitcher month={month} onChange={setMonth} />
        </View>
        {active.length ? (
          <IconButton icon="refresh" accessibilityLabel="Refresh" onPress={() => refresh.mutate()} disabled={refresh.isPending} iconColor={c.primary} />
        ) : null}
      </View>

      <TextField
        label="Search"
        hideLabel
        icon="search"
        value={search}
        onChangeText={setSearch}
        placeholder="Search descriptions"
        autoCapitalize="none"
        returnKeyType="search"
        right={
          search ? <IconButton icon="close" accessibilityLabel="Clear search" onPress={clearSearch} variant="plain" size={32} /> : null
        }
      />
      {categories.data ? (
        <CategoryFilterBar
          categories={categories.data}
          value={category ?? null}
          onChange={(v) => router.setParams({ category: v === "all" ? undefined : v })}
        />
      ) : null}
      {accounts.data && accounts.data.length > 1 ? (
        <AccountPills
          accounts={accounts.data}
          all
          scroll
          showLabel={false}
          value={account ?? null}
          onChange={(v) => router.setParams({ account: v === "all" ? undefined : v })}
        />
      ) : null}
      {filtered && items.length > 0 ? (
        <View style={styles.summary}>
          <Text style={[type.callout, { color: c.muted, flex: 1 }]} numberOfLines={2}>
            {`${filterName} · ${items.length}${query.hasNextPage ? "+" : ""} transaction${items.length === 1 ? "" : "s"}${filterTotal}`}
          </Text>
          <LinkText onPress={() => router.setParams({ category: undefined, account: undefined })}>Clear</LinkText>
        </View>
      ) : null}

      {query.isPending ? (
        <SkeletonRows />
      ) : query.isError ? (
        <InlineRetry what="transactions" onRetry={() => query.refetch()} />
      ) : items.length === 0 && q ? (
        <EmptyState icon="search" message={`No transactions match "${q}"`} action="Clear search" onAction={clearSearch} />
      ) : items.length === 0 && filtered ? (
        <EmptyState
          icon="funnel-outline"
          message="No transactions match these filters"
          action="Clear filters"
          onAction={() => router.setParams({ category: undefined, account: undefined })}
        />
      ) : items.length === 0 ? (
        <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
      ) : (
        groupByDate(items).map((g) => (
          <View key={g.date} testID="transaction-group" style={{ gap: 8 }}>
            <Text testID="group-header" style={[type.overline, styles.groupHeader, { color: c.muted }]}>
              {formatDayHeader(g.date)}
            </Text>
            <ListGroup>
              {g.items.map((t) => {
                const i = rowIndex++;
                const cat = t.categoryId ? categoryById.get(t.categoryId) : undefined;
                return (
                  <FadeIn key={t.id} index={i < 10 ? i : undefined}>
                    <TransactionRow
                      tx={t}
                      category={cat ? { icon: cat.icon, color: cat.color } : null}
                      onPress={() => router.push(`/transaction/${t.id}`)}
                    />
                  </FadeIn>
                );
              })}
            </ListGroup>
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
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: -4 },
  groupHeader: { marginTop: 4, paddingHorizontal: 4 },
});
