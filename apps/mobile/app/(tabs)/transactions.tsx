import { formatDayHeader, formatMoney, formatMonth, formatSignedMoney, isValidMonth, monthOf } from "@money/core";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { CategoryGrid } from "../../components/CategoryGrid";
import { Fab } from "../../components/Fab";
import { MonthSwitcher } from "../../components/MonthSwitcher";
import { FadeIn } from "../../components/motion";
import { AccountPills, CategoryFilterBar } from "../../components/Pill";
import { RowActionsSheet } from "../../components/RowActionsSheet";
import { EmptyState, InlineRetry, SkeletonRows } from "../../components/States";
import { TransactionRow } from "../../components/TransactionRow";
import { Button, IconButton, LinkText, ListGroup, Screen, TextField } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { api, ApiError } from "../../lib/api";
import { haptics } from "../../lib/motion";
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

/** The day's signed total in the base currency, transfers left out; null when the day has only transfers (PRD FR-12). */
export function dayTotal(items: Transaction[]): string | null {
  const counted = items.filter((t) => !t.isTransfer);
  if (!counted.length) return null;
  const currency = counted[0]!.baseCurrency ?? counted[0]!.currency;
  return formatSignedMoney(
    counted.reduce((sum, t) => sum + (t.baseAmount ?? t.amount), 0),
    currency,
  );
}

/**
 * Ids that were not in the previous render of the same list (same filters, same number of
 * pages), so a row added elsewhere pops in (PRD UI-009b). The first load, a filter or month
 * change and Load more mark nothing.
 */
function useNewIds(ids: string[], listKey: string): ReadonlySet<string> {
  const sig = ids.join(",");
  const [seen, setSeen] = useState<{ key: string; sig: string; ids: ReadonlySet<string>; fresh: ReadonlySet<string> }>(() => ({
    key: listKey,
    sig,
    ids: new Set(ids),
    fresh: NO_IDS,
  }));
  if (seen.key === listKey && seen.sig === sig) return seen.fresh;
  // The list changed since the last render: remember it (React's "adjust state while rendering").
  const fresh = seen.key === listKey && seen.ids.size > 0 ? new Set(ids.filter((id) => !seen.ids.has(id))) : NO_IDS;
  setSeen({ key: listKey, sig, ids: new Set(ids), fresh });
  return fresh;
}
const NO_IDS: ReadonlySet<string> = new Set();

const DELETE_DELAY = 5000;
type Page = { items: Transaction[]; nextCursor: string | null };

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
  // Deferred delete (PRD FR-11): the row hides at once and the DELETE waits 5000 ms behind Undo.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const setRowHidden = useCallback((id: string, on: boolean) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const commitDelete = useCallback(
    async (id: string) => {
      clearTimeout(pending.current.get(id));
      pending.current.delete(id);
      try {
        await api<void>(`/transactions/${id}`, { method: "DELETE" });
        await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      } catch {
        toast({ message: "Couldn't delete the transaction", tone: "danger" });
      }
      setRowHidden(id, false);
    },
    [queryClient, toast, setRowHidden],
  );
  const flushDeletes = useCallback(() => {
    for (const id of [...pending.current.keys()]) void commitDelete(id);
  }, [commitDelete]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state === "background" && flushDeletes());
    return () => sub.remove();
  }, [flushDeletes]);
  // Leaving the screen sends what is still waiting.
  const flushRef = useRef(flushDeletes);
  useEffect(() => {
    flushRef.current = flushDeletes;
  }, [flushDeletes]);
  useEffect(() => () => flushRef.current(), []);

  const deleteLater = (tx: Transaction) => {
    haptics.warning();
    setRowHidden(tx.id, true);
    pending.current.set(
      tx.id,
      setTimeout(() => void commitDelete(tx.id), DELETE_DELAY),
    );
    toast({
      message: "Transaction deleted",
      action: {
        label: "Undo",
        onPress: () => {
          if (!pending.current.has(tx.id)) return;
          clearTimeout(pending.current.get(tx.id));
          pending.current.delete(tx.id);
          setRowHidden(tx.id, false);
        },
      },
      duration: DELETE_DELAY,
    });
  };

  // The actions sheet (long-press, or right-click on web) and its category picker.
  const [actionsFor, setActionsFor] = useState<Transaction | null>(null);
  const [categoryFor, setCategoryFor] = useState<Transaction | null>(null);
  const setCategory = useMutation({
    mutationFn: ({ id, categoryId }: { id: string; categoryId: string }) =>
      api<Transaction>(`/transactions/${id}`, { method: "PATCH", body: { categoryId } }),
    onSuccess: async (updated) => {
      setCategoryFor(null);
      queryClient.setQueriesData<InfiniteData<Page>>({ queryKey: ["transactions"] }, (old) =>
        old ? { ...old, pages: old.pages.map((p) => ({ ...p, items: p.items.map((t) => (t.id === updated.id ? updated : t)) })) } : old,
      );
      toast("Transaction saved");
      await Promise.all(TRANSACTION_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: (e) => toast({ message: e instanceof ApiError ? e.message : "Couldn't save the transaction", tone: "danger" }),
  });

  const items = (query.data?.pages.flatMap((p) => p.items) ?? []).filter((t) => !hidden.has(t.id));
  const newIds = useNewIds(
    items.map((t) => t.id),
    JSON.stringify([month, category, account, q, query.data?.pages.length ?? 0]),
  );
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
        <EmptyState size={120} message={`No transactions match "${q}"`} action="Clear search" onAction={clearSearch} />
      ) : items.length === 0 && filtered ? (
        <EmptyState
          size={120}
          message="No transactions match these filters"
          action="Clear filters"
          onAction={() => router.setParams({ category: undefined, account: undefined })}
        />
      ) : items.length === 0 ? (
        <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
      ) : (
        groupByDate(items).map((g) => (
          <View key={g.date} testID="transaction-group" style={{ gap: 8 }}>
            <View style={styles.groupHead}>
              <Text testID="group-header" style={[type.overline, { color: c.muted, flex: 1 }]}>
                {formatDayHeader(g.date)}
              </Text>
              {dayTotal(g.items) ? (
                <Text testID="group-total" numberOfLines={1} style={[styles.groupTotal, { color: c.muted }]}>
                  {dayTotal(g.items)}
                </Text>
              ) : null}
            </View>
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
                      onLongPress={() => {
                        haptics.impactLight();
                        setActionsFor(t);
                      }}
                      onContextMenu={() => setActionsFor(t)}
                      onChangeCategory={() => setCategoryFor(t)}
                      onDelete={() => deleteLater(t)}
                      isNew={newIds.has(t.id)}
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

      <RowActionsSheet
        tx={actionsFor}
        onClose={() => setActionsFor(null)}
        onEdit={(t) => {
          setActionsFor(null);
          router.push(`/transaction/${t.id}`);
        }}
        onChangeCategory={(t) => {
          setActionsFor(null);
          setCategoryFor(t);
        }}
        onDelete={(t) => {
          setActionsFor(null);
          deleteLater(t);
        }}
      />
      <BottomSheet visible={Boolean(categoryFor)} onClose={() => setCategoryFor(null)} title="Pick a category" testID="category-sheet">
        {categoryFor && categories.data ? (
          <CategoryGrid
            categories={categories.data}
            value={categoryFor.categoryId}
            showLabel={false}
            limit={99}
            onChange={(id) => setCategory.mutate({ id: categoryFor.id, categoryId: id })}
          />
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: -4 },
  groupHead: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 4, paddingHorizontal: 4 },
  groupTotal: { ...type.caption, fontFamily: type.overline.fontFamily, flexShrink: 0, fontVariant: ["tabular-nums"] },
});
