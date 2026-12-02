import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMonth, isValidMonth, monthOf } from "@money/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { AiConsent } from "../components/ai/AiConsent";
import { Badge } from "../components/Badge";
import { AiMark } from "../components/brand/AiMark";
import { CategoryChart } from "../components/CategoryChart";
import { MerchantAvatar } from "../components/MerchantAvatar";
import { MonthSwitcher } from "../components/MonthSwitcher";
import { AiGradientBorder } from "../components/insights/AiGradientBorder";
import { FadeIn, PressableScale, Thinking } from "../components/motion";
import { Pill } from "../components/Pill";
import { ProgressBar } from "../components/ProgressBar";
import { EmptyState, InlineRetry, SkeletonBlock, SkeletonCard } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, Card, IconButton, LinkText, ListGroup, Screen, SectionLabel, TextField } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useMotionEnabled } from "../lib/motion";
import { useAiStatus, useCategories, useInsights, useSummary } from "../lib/queries";
import { relativeTime } from "../lib/relative-time";
import { useColors } from "../lib/theme";
import { radius, type } from "../lib/tokens";
import type { AskAnswer, BudgetLine, Category, Insights, InsightsResponse } from "../lib/types";

const ASK_SUGGESTIONS = ["Where can I save?", "Why is this month different?", "How much on eating out?"];
const ASK_FAILED = "Couldn't get an answer. Try again.";

/** `Where can I save?` → `where-can-i-save`. */
function suggestionSlug(q: string): string {
  return q
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "");
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function RefreshButton({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const motion = useMotionEnabled();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!motion || !busy) return;
    turn.value = 0;
    turn.value = withRepeat(withTiming(1, { duration: 600, easing: Easing.linear }), -1, false);
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [busy, motion, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return (
    <Animated.View style={motion ? spin : null}>
      <IconButton icon="refresh" accessibilityLabel="Refresh insights" onPress={onPress} disabled={busy} />
    </Animated.View>
  );
}

/** One tappable row in an insights list: avatar, title, plain-words text, optional right side. */
function InsightRow({
  avatar,
  title,
  text,
  right,
  onPress,
  testID,
  index,
}: {
  avatar: ReactNode;
  title: string;
  text: string;
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
  index: number;
}) {
  const c = useColors();
  const body = (
    <View style={styles.row}>
      {avatar}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: c.text, fontWeight: "600" }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[type.callout, { color: c.muted, fontWeight: "400" }]}>{text}</Text>
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={c.muted} /> : null}
    </View>
  );
  return (
    <FadeIn index={index} testID={testID}>
      {onPress ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} onPress={onPress} scaleTo={0.99}>
          {body}
        </PressableScale>
      ) : (
        body
      )}
    </FadeIn>
  );
}

function AskBox({ month }: { month: string }) {
  const c = useColors();
  const [question, setQuestion] = useState("");
  const [thread, setThread] = useState<{ q: string; answer?: AskAnswer; error?: string }[]>([]);
  const ask = useMutation({
    mutationFn: (q: string) => api<AskAnswer>("/insights/ask", { method: "POST", body: { month, question: q } }),
  });
  const send = (text: string) => {
    const q = text.trim();
    if (!q || ask.isPending) return;
    setQuestion("");
    setThread((t) => [...t, { q }]);
    ask.mutate(q, {
      onSuccess: (answer) => setThread((t) => t.map((m, i) => (i === t.length - 1 ? { ...m, answer } : m))),
      onError: (e) => {
        const error = e instanceof ApiError && (e.status === 429 || e.status === 422) ? e.message : ASK_FAILED;
        setThread((t) => t.map((m, i) => (i === t.length - 1 ? { ...m, error } : m)));
      },
    });
  };
  return (
    <Card testID="insights-ask">
      <Text accessibilityRole="header" style={[type.headline, { color: c.text }]}>
        Ask about my spending
      </Text>
      <View style={styles.wrap}>
        {ASK_SUGGESTIONS.map((s) => (
          <Pill key={s} testID={`suggestion-${suggestionSlug(s)}`} role="button" label={s} selected={false} onPress={() => send(s)} />
        ))}
      </View>
      {thread.map((m, i) => (
        <View key={i} style={{ gap: 8 }}>
          <FadeIn style={[styles.bubble, styles.mine, { backgroundColor: c.primarySoft }]}>
            <Text style={[type.body, { color: c.text }]}>{m.q}</Text>
          </FadeIn>
          <View style={styles.answerRow}>
            <View style={[styles.aiAvatar, { backgroundColor: c.aiSoft }]}>
              <AiMark size={28} />
            </View>
            {m.answer ? (
              <FadeIn style={[styles.bubble, { backgroundColor: c.surface2, flex: 1 }]} testID="ask-answer">
                <Text style={[type.body, { color: c.text }]}>{m.answer.answer}</Text>
                {m.answer.categories.length ? (
                  <View style={[styles.wrap, { marginTop: 8 }]}>
                    {m.answer.categories.map((cat) => (
                      <Pill
                        key={cat.id}
                        role="button"
                        label={cat.name}
                        selected={false}
                        leading={<View style={[styles.dot, { backgroundColor: cat.color }]} />}
                        onPress={() => router.push({ pathname: "/transactions", params: { month, category: cat.id } })}
                      />
                    ))}
                  </View>
                ) : null}
              </FadeIn>
            ) : m.error ? (
              <View style={[styles.bubble, { backgroundColor: c.dangerSoft, flex: 1 }]}>
                <Text accessibilityRole="alert" style={[type.body, { color: c.danger }]}>
                  {m.error}
                </Text>
              </View>
            ) : (
              <View style={[styles.bubble, { backgroundColor: c.surface2 }]}>
                <Thinking variant="dots" label="Thinking" />
              </View>
            )}
          </View>
        </View>
      ))}
      <View style={styles.askRow}>
        <View style={{ flex: 1 }}>
          <TextField
            label="Your question"
            hideLabel
            value={question}
            onChangeText={setQuestion}
            placeholder="e.g. How much did I spend on travel this year?"
            maxLength={300}
            multiline
            // Return sends (Shift+Return adds a line on web); multiline inputs otherwise insert a newline.
            submitBehavior="submit"
            returnKeyType="send"
            onSubmitEditing={Platform.OS === "web" ? undefined : () => send(question)}
            onKeyPress={
              Platform.OS === "web"
                ? (e) => {
                    const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                    if (ev.key === "Enter" && !ev.shiftKey) {
                      (e as unknown as { preventDefault: () => void }).preventDefault();
                      send(question);
                    }
                  }
                : undefined
            }
            style={{ minHeight: 48 }}
          />
        </View>
        <IconButton icon="arrow-up" variant="primary" accessibilityLabel="Ask" onPress={() => send(question)} disabled={!question.trim() || ask.isPending} />
      </View>
      <Text style={[type.caption, { color: c.muted }]}>
        AI answers can be wrong. Only totals by category and merchant are shared, never account numbers.
      </Text>
    </Card>
  );
}

function Sections({
  month,
  data,
  categories,
  budgets,
}: {
  month: string;
  data: Insights;
  categories: Category[];
  budgets: BudgetLine[];
}) {
  const c = useColors();
  const byName = new Map(categories.map((cat) => [cat.name.toLowerCase(), cat]));
  const budgetOf = new Map(budgets.map((b) => [b.name.toLowerCase(), b]));
  const drill = (name: string | null) => {
    const cat = name ? byName.get(name.toLowerCase()) : undefined;
    router.push({ pathname: "/transactions", params: cat ? { month, category: cat.id } : { month } });
  };
  return (
    <>
      {data.changes.length ? (
        <View testID="insights-changes" style={styles.section}>
          <SectionLabel>Biggest changes vs last month</SectionLabel>
          <ListGroup>
            {data.changes.map((ch, i) => {
              const cat = byName.get(ch.category.toLowerCase());
              return (
                <InsightRow
                  key={i}
                  index={i}
                  avatar={<MerchantAvatar name={ch.category} category={cat ?? null} />}
                  title={ch.category}
                  text={ch.text}
                  right={
                    ch.direction === "up" ? (
                      <Badge label="Up" tone="warning" icon="arrow-up" />
                    ) : (
                      <Badge label="Down" tone="income" icon="arrow-down" />
                    )
                  }
                  onPress={() => drill(ch.category)}
                />
              );
            })}
          </ListGroup>
        </View>
      ) : null}

      {data.unusual.length ? (
        <View testID="insights-unusual" style={styles.section}>
          <SectionLabel>One-offs and surprises</SectionLabel>
          <ListGroup>
            {data.unusual.map((u, i) => (
              <InsightRow
                key={i}
                index={i}
                avatar={<MerchantAvatar name={u.merchant} />}
                title={u.merchant}
                text={u.text}
                onPress={() => router.push({ pathname: "/transactions", params: { month, q: u.merchant } })}
              />
            ))}
          </ListGroup>
        </View>
      ) : null}

      {data.subscriptions.length ? (
        <View testID="insights-subscriptions" style={styles.section}>
          <SectionLabel>Subscriptions worth a look</SectionLabel>
          <ListGroup>
            {data.subscriptions.map((s, i) => (
              <InsightRow
                key={i}
                index={i}
                avatar={<MerchantAvatar name={s.name} icon="repeat" />}
                title={s.name}
                text={s.text}
              />
            ))}
          </ListGroup>
          <LinkText onPress={() => router.push("/recurring")}>See all recurring payments</LinkText>
        </View>
      ) : null}

      {data.budgetRisks.length ? (
        <View testID="insights-budget-risk" style={styles.section}>
          <SectionLabel>Budget risk</SectionLabel>
          <ListGroup inset={16}>
            {data.budgetRisks.map((r, i) => {
              const b = budgetOf.get(r.category.toLowerCase());
              return (
                <FadeIn key={i} index={i}>
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={`${r.category}. ${r.text}`}
                    onPress={() => router.push({ pathname: "/budgets", params: { month } })}
                    scaleTo={0.99}
                    style={styles.riskRow}
                  >
                    <View style={styles.rowHead}>
                      <Text style={[type.body, { color: c.text, fontWeight: "600", flex: 1 }]}>{r.category}</Text>
                      <Badge label={r.level === "over" ? "Over" : "Watch"} tone={r.level === "over" ? "danger" : "warning"} />
                    </View>
                    {b ? <ProgressBar percent={b.percent} status={r.level === "over" ? "over" : "warning"} label={`${r.category} budget`} index={i} height={8} /> : null}
                    <Text style={[type.callout, { color: c.muted, fontWeight: "400" }]}>{r.text}</Text>
                  </PressableScale>
                </FadeIn>
              );
            })}
          </ListGroup>
        </View>
      ) : null}

      {data.tips.length ? (
        <View testID="insights-tips" style={styles.section}>
          <SectionLabel>Tips</SectionLabel>
          {data.tips.map((t, i) => {
            const cat = t.category ? byName.get(t.category.toLowerCase()) : undefined;
            return (
              <FadeIn key={i} index={i}>
                <Card lipped testID="insight-tip" style={styles.tip}>
                  <View testID="tip-number" style={[styles.tipNum, { backgroundColor: c.gold }]}>
                    <Text maxFontSizeMultiplier={1.2} style={[type.headline, styles.tipNumText, { color: c.onGold }]}>
                      {String(i + 1)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[type.headline, { color: c.text }]}>{t.title}</Text>
                    <Text style={[type.body, { color: c.muted }]}>{t.text}</Text>
                    {cat ? (
                      <View style={{ marginTop: 6 }}>
                        <Pill
                          role="button"
                          label={cat.name}
                          selected={false}
                          leading={<View style={[styles.dot, { backgroundColor: cat.color }]} />}
                          onPress={() => drill(cat.name)}
                        />
                      </View>
                    ) : null}
                  </View>
                </Card>
              </FadeIn>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

export default function InsightsScreen() {
  const c = useColors();
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isValidMonth(params.month) && params.month <= monthOf() ? params.month : monthOf();
  const ai = useAiStatus();
  const ready = ai.available && ai.consented;
  const insights = useInsights(month, ready);
  const summary = useSummary(month);
  const categories = useCategories();
  const budgets = useQuery({
    queryKey: ["budgets", { month }],
    queryFn: () => api<{ currency: string; items: BudgetLine[] }>(`/budgets?month=${month}`),
    enabled: ready,
  });
  const refresh = useMutation({
    mutationFn: () => api<InsightsResponse>("/insights/refresh", { method: "POST", body: { month } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["insights", { month }] });
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
  });
  const setMonth = (m: string) => router.setParams({ month: m });
  const data = insights.data;
  const busy = refresh.isPending || data?.status === "pending";

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Back" onPress={goBack} />
      <Text accessibilityRole="header" style={[type.title2, { color: c.text, flex: 1 }]}>
        Insights
      </Text>
      {ready && data && data.status !== "empty" ? <RefreshButton busy={busy} onPress={() => refresh.mutate()} /> : null}
    </View>
  );

  let content: ReactNode;
  if (ai.isPending) {
    content = <SkeletonCard lines={3} />;
  } else if (!ai.available) {
    content = <EmptyState art={<AiMark size={56} />} message="Insights aren't available right now." />;
  } else if (!ai.consented || (insights.error instanceof ApiError && insights.error.code === "AI_CONSENT_REQUIRED")) {
    content = <AiConsent title="Let Claude explain your spending" onNotNow={goBack} />;
  } else if (insights.isPending) {
    content = (
      <View style={{ gap: 16 }} accessibilityLabel="Loading">
        <SkeletonBlock height={120} />
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </View>
    );
  } else if (insights.isError) {
    if (insights.error instanceof ApiError && insights.error.code === "AI_UNAVAILABLE") {
      content = <EmptyState art={<AiMark size={56} />} message="Insights aren't available right now." />;
    } else {
      content = <InlineRetry what="insights" onRetry={() => insights.refetch()} />;
    }
  } else if (data!.status === "empty") {
    content = (
      <EmptyState
        art={<AiMark size={56} />}
        message={`Not enough transactions in ${formatMonth(month)} yet.`}
        action="Add transaction"
        onAction={() => router.push({ pathname: "/transaction/new", params: { month } })}
      />
    );
  } else {
    const d = data!;
    content = (
      <>
        {d.status === "pending" ? (
          <Card testID="insights-thinking" style={[styles.thinking, { backgroundColor: c.aiSoft }]}>
            <Thinking label="Looking at your month…" />
            <Text style={[type.caption, { color: c.muted, textAlign: "center" }]}>This usually takes under a minute.</Text>
          </Card>
        ) : d.status === "failed" ? (
          <Card testID="insights-failed" style={{ backgroundColor: c.dangerSoft }}>
            <View style={styles.rowHead}>
              <Ionicons name="alert-circle" size={20} color={c.danger} />
              <Text style={[type.body, { color: c.text, flex: 1 }]}>{d.error}</Text>
            </View>
            <Button title="Try again" variant="secondary" onPress={() => refresh.mutate()} loading={refresh.isPending} />
          </Card>
        ) : (
          <FadeIn>
            <AiGradientBorder testID="insights-summary">
              <View style={styles.rowHead}>
                <AiMark size={20} decorative />
                <Text style={[type.overline, { color: c.ai, flex: 1 }]}>{formatMonth(month)}</Text>
                <Badge label="AI" tone="ai" />
              </View>
              <Text style={[type.title2, { color: c.text }]}>{d.insights.headline}</Text>
              <Text style={[type.body, { color: c.text }]}>{d.insights.summary}</Text>
              <Text style={[type.caption, { color: c.muted }]}>{`Updated ${relativeTime(d.generatedAt)}`}</Text>
              {d.stale ? (
                <View style={[styles.stale, { backgroundColor: c.surface2 }]}>
                  <Ionicons name="time-outline" size={16} color={c.warning} />
                  <Text style={[type.caption, { color: c.text, flex: 1 }]}>Your transactions changed since this was written.</Text>
                  <Button title="Refresh" size="sm" variant="ghost" fullWidth={false} onPress={() => refresh.mutate()} loading={refresh.isPending} />
                </View>
              ) : null}
            </AiGradientBorder>
          </FadeIn>
        )}

        {summary.data && summary.data.month === month && summary.data.byCategory.length ? (
          <View testID="insights-where" style={styles.section}>
            <SectionLabel>Where your money went</SectionLabel>
            <Card>
              <CategoryChart
                items={summary.data.byCategory}
                currency={summary.data.currency}
                icons={Object.fromEntries((categories.data ?? []).map((cat) => [cat.id, cat.icon]))}
                onSelect={(item) =>
                  router.push({ pathname: "/transactions", params: item.categoryId ? { month, category: item.categoryId } : { month } })
                }
              />
            </Card>
          </View>
        ) : null}

        {d.status === "ready" ? (
          <Sections month={month} data={d.insights} categories={categories.data ?? []} budgets={budgets.data?.items ?? []} />
        ) : null}

        <AskBox key={month} month={month} />
      </>
    );
  }

  return (
    <Screen header={header}>
      <MonthSwitcher month={month} onChange={setMonth} />
      {content}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  section: { gap: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 64 },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  riskRow: { padding: 16, gap: 8 },
  tip: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  tipNum: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  tipNumText: { lineHeight: 20, textAlign: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bubble: { borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10, maxWidth: "88%" },
  mine: { alignSelf: "flex-end" },
  answerRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  aiAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", marginTop: 4 },
  askRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  dot: { width: 20, height: 20, borderRadius: 10 },
  thinking: { alignItems: "center", paddingVertical: 32 },
  stale: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.md, paddingLeft: 12 },
});
