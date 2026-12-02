import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMonth, formatSignedMoney, formatMoney, isValidMonth, monthOf } from "@money/core";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { BalanceHeader, spendDelta, StatPill } from "../../components/BalanceHeader";
import { AiMark } from "../../components/brand/AiMark";
import { Logo } from "../../components/brand/Logo";
import { CategoryChart } from "../../components/CategoryChart";
import { Chunky } from "../../components/Chunky";
import { HealthRing } from "../../components/home/HealthRing";
import { StreakChip } from "../../components/home/StreakChip";
import { InsightsCard } from "../../components/insights/InsightsCard";
import { MonthSwitcher } from "../../components/MonthSwitcher";
import { FadeIn } from "../../components/motion";
import { Banner, EmptyState, InlineRetry, SkeletonBlock, SkeletonCard } from "../../components/States";
import { TrendChart } from "../../components/TrendChart";
import { Button, Card, IconButton, Screen, SectionLabel, type IconOrArt } from "../../components/ui";
import { api } from "../../lib/api";
import { useAiStatus, useBankConnections, useCategories } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { lip, radius, space, type } from "../../lib/tokens";
import type { BudgetLine, Summary } from "../../lib/types";

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/**
 * A chunky quick action tile (PRD §8.6 Quick action tile): `minHeight` 96, a 48 px icon
 * tile, lip 4. The `primary` tile (New transaction) has a Grape face, the others `surface`.
 * Visible labels stay short; the accessible name is the full string.
 */
export function QuickAction({
  icon,
  art,
  label,
  accessibilityLabel,
  onPress,
  primary = false,
}: IconOrArt & {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const c = useColors();
  const ink = primary ? c.onPrimary : c.primaryText;
  return (
    <Chunky
      testID="quick-action"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      lipColor={primary ? c.primaryLip : c.outline}
      depth={lip.card}
      radius={radius.lg}
      style={styles.actionLip}
      faceStyle={[
        styles.action,
        primary ? { backgroundColor: c.primary, borderColor: c.primary } : { backgroundColor: c.surface, borderColor: c.outline },
      ]}
    >
      <View testID="quick-action-icon" style={[styles.actionIcon, { backgroundColor: primary ? c.primaryLip : c.primarySoft }]}>
        {art ?? <Ionicons name={icon!} size={26} color={ink} />}
      </View>
      <Text
        testID="quick-action-label"
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={type.caption.maxFontSizeMultiplier}
        style={[styles.actionLabel, { color: primary ? c.onPrimary : c.text }]}
      >
        {label}
      </Text>
    </Chunky>
  );
}

export default function HomeScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isValidMonth(params.month) ? params.month : monthOf();
  const summary = useQuery({
    queryKey: ["summary", { month }],
    queryFn: () => api<Summary>(`/summary?month=${month}`),
    placeholderData: (prev) => prev,
  });
  const budgets = useQuery({
    queryKey: ["budgets", { month }],
    queryFn: () => api<{ currency: string; items: BudgetLine[] }>(`/budgets?month=${month}`),
  });
  const budgetItems = budgets.data?.items ?? [];
  const banks = useBankConnections();
  const categories = useCategories();
  const ai = useAiStatus();
  const expired = banks.data?.find((b) => b.status === "expired");
  const setMonth = (m: string) => router.setParams({ month: m });
  const add = () => router.push({ pathname: "/transaction/new", params: { month } });
  const upload = () => router.push("/smart-import");
  const openBudgets = () => router.push({ pathname: "/budgets", params: { month } });
  const insights = () => router.push({ pathname: "/insights", params: { month } });
  const icons = Object.fromEntries((categories.data ?? []).map((cat) => [cat.id, cat.icon]));
  // Previous month's data stays on screen (dimmed) while the new month loads.
  const data = summary.data && summary.data.month === month ? summary.data : undefined;
  const stale = summary.isPlaceholderData;

  return (
    <Screen>
      <View style={styles.topBar}>
        <Logo size={28} variant="mark" decorative />
        <Text style={[type.callout, { color: c.muted, flex: 1 }]}>{greeting()}</Text>
        <StreakChip />
        {ai.available ? <IconButton art={<AiMark size={22} decorative />} accessibilityLabel="Insights" onPress={insights} /> : null}
      </View>
      <MonthSwitcher month={month} onChange={setMonth} />

      {expired ? (
        <Banner text={`${expired.institutionName} connection expired — Reconnect`} onPress={() => router.push("/settings/banks")} />
      ) : null}
      {summary.isPending ? (
        <View style={{ gap: 16 }}>
          <SkeletonBlock height={160} />
          <View style={styles.actions}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.actionSkeleton, { backgroundColor: c.surface2 }]} />
            ))}
          </View>
          <SkeletonCard lines={4} />
        </View>
      ) : summary.isError ? (
        <InlineRetry what="the summary" onRetry={() => summary.refetch()} />
      ) : !summary.data.hasTransactions ? (
        <EmptyState
          message="No transactions yet"
          hint="Add one by hand or upload a bank statement."
          action="Add transaction"
          onAction={add}
        >
          {ai.available ? <Button title="Upload a statement" variant="secondary" icon="cloud-upload-outline" onPress={upload} /> : null}
        </EmptyState>
      ) : !data || (data.income === 0 && data.spent === 0 && !stale) ? (
        data ? (
          <EmptyState message={`No transactions in ${formatMonth(month)}`} action="Add transaction" onAction={add} />
        ) : (
          <SkeletonBlock height={160} />
        )
      ) : (
        <View style={{ gap: 16, opacity: stale ? 0.4 : 1 }}>
          <FadeIn>
            <View testID="home-hero-lip" style={[styles.heroLip, { backgroundColor: c.primary }]}>
              <View testID="home-hero" style={[styles.hero, { backgroundColor: c.surface, borderColor: c.primary }]}>
                <BalanceHeader
                  overline={formatMonth(month)}
                  testID="home-spent"
                  label="Spent"
                  value={data.spent}
                  currency={data.currency}
                  delta={spendDelta(data.trend, month, data.currency)}
                >
                  <View style={styles.pills}>
                    <StatPill label="Income" value={formatMoney(data.income, data.currency)} color={c.incomeText} />
                    <StatPill label="Net" value={formatSignedMoney(data.net, data.currency)} />
                  </View>
                </BalanceHeader>
              </View>
            </View>
          </FadeIn>
          <FadeIn delay={60} style={styles.actions} testID="home-quick-actions">
            <QuickAction icon="add" label="New" accessibilityLabel="New transaction" onPress={add} primary />
            {ai.available ? (
              <>
                <QuickAction icon="cloud-upload-outline" label="Upload" accessibilityLabel="Upload a statement or receipt" onPress={upload} />
                <QuickAction art={<AiMark size={28} decorative />} label="Insights" accessibilityLabel="See insights" onPress={insights} />
              </>
            ) : (
              <>
                <QuickAction icon="document-text-outline" label="Import CSV" accessibilityLabel="Import CSV" onPress={() => router.push("/import")} />
                <QuickAction icon="pie-chart-outline" label="Budgets" accessibilityLabel="Budgets" onPress={openBudgets} />
              </>
            )}
          </FadeIn>
          {budgetItems.length ? (
            <FadeIn delay={90}>
              <HealthRing items={budgetItems} month={month} onPress={openBudgets} />
            </FadeIn>
          ) : null}
          {ai.available ? <InsightsCard month={month} /> : null}
          {data.byCategory.length ? (
            <>
              <SectionLabel>Where it went</SectionLabel>
              <FadeIn delay={120}>
                <Card>
                  <CategoryChart
                    items={data.byCategory}
                    currency={data.currency}
                    icons={icons}
                    onSelect={(item) =>
                      router.push({
                        pathname: "/transactions",
                        params: item.categoryId ? { month, category: item.categoryId } : { month },
                      })
                    }
                  />
                </Card>
              </FadeIn>
            </>
          ) : null}
          <SectionLabel>Last 6 months</SectionLabel>
          <FadeIn delay={180}>
            <Card>
              <TrendChart trend={data.trend} currency={data.currency} selected={month} onSelectMonth={setMonth} />
            </Card>
          </FadeIn>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44, paddingHorizontal: 4, marginBottom: -12 },
  pills: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 },
  actions: { flexDirection: "row", gap: space.md },
  actionLip: { flex: 1 },
  action: { minHeight: 96 - lip.card, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: space.sm, paddingHorizontal: space.md, borderWidth: 2 },
  actionIcon: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  actionLabel: { fontFamily: type.headline.fontFamily, fontSize: 13, lineHeight: 18, textAlign: "center" },
  actionSkeleton: { flex: 1, height: 96, borderRadius: radius.lg },
  heroLip: { borderRadius: radius.xl, paddingBottom: lip.hero },
  hero: { borderRadius: radius.xl, padding: space.xxl, borderWidth: 2 },
});
