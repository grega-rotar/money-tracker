import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { ApiError } from "../../lib/api";
import { useAiStatus, useInsights } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";
import { Badge } from "../Badge";
import { AiMark } from "../brand/AiMark";
import { FadeIn, Thinking } from "../motion";
import { SkeletonCard } from "../States";
import { Card } from "../ui";

function CardHead() {
  const c = useColors();
  return (
    <View style={styles.row}>
      <AiMark size={18} decorative />
      <Text style={[type.overline, { color: c.ai, flex: 1 }]}>Insights</Text>
      <Badge label="AI" tone="ai" />
    </View>
  );
}

function SeeAll() {
  const c = useColors();
  return (
    <View style={styles.row}>
      <Text style={[type.callout, { color: c.primary, fontWeight: "600", flex: 1 }]}>See all insights</Text>
      <Ionicons name="chevron-forward" size={18} color={c.primary} />
    </View>
  );
}

/**
 * Home's AI card (spec 9.1): the month's headline and summary plus one tip, tapping
 * through to the Insights screen. Rendered only while AI is on; a month without
 * spending gets a not-enough-data line; hidden on failed and any error, so it never
 * shows a broken state on Home.
 */
export function InsightsCard({ month }: { month: string }) {
  const c = useColors();
  const ai = useAiStatus();
  const insights = useInsights(month, ai.available && ai.consented);
  const open = () => router.push({ pathname: "/insights", params: { month } });
  const tint = { backgroundColor: c.aiSoft };

  if (!ai.available) return null;
  if (!ai.consented || (insights.error instanceof ApiError && insights.error.code === "AI_CONSENT_REQUIRED")) {
    return (
      <FadeIn>
        <Card testID="insights-card" style={tint} onPress={open} accessibilityLabel="Turn on insights">
          <CardHead />
          <Text style={[type.headline, { color: c.text }]}>Want Claude to explain where your money went?</Text>
          <Text style={[type.body, { color: c.muted }]}>Plain-words insights and tips for every month.</Text>
          <View style={styles.row}>
            <Text style={[type.callout, { color: c.primary, fontWeight: "600", flex: 1 }]}>Turn on insights</Text>
            <Ionicons name="chevron-forward" size={18} color={c.primary} />
          </View>
        </Card>
      </FadeIn>
    );
  }
  if (insights.isPending) return <SkeletonCard lines={3} />;
  if (insights.isError) return null;
  const data = insights.data;
  if (data.status === "failed") return null;
  if (data.status === "empty") {
    return (
      <Card testID="insights-card" style={tint}>
        <CardHead />
        <Text style={[type.body, { color: c.text }]}>{"Add a few more transactions and I'll tell you where your money goes."}</Text>
      </Card>
    );
  }
  if (data.status === "pending") {
    return (
      <Card testID="insights-card" style={[tint, styles.thinking]}>
        <Thinking size={40} label="Looking at your month…" />
      </Card>
    );
  }
  const tip = data.insights.tips[0];
  return (
    <FadeIn>
      <Card testID="insights-card" style={tint} onPress={open} accessibilityLabel={`Insights: ${data.insights.headline}. See all insights`}>
        <CardHead />
        <Text style={[type.headline, { color: c.text }]} numberOfLines={2}>
          {data.insights.headline}
        </Text>
        <Text style={[type.body, { color: c.text }]} numberOfLines={3}>
          {data.insights.summary}
        </Text>
        {tip ? (
          <View style={styles.row}>
            <Ionicons name="bulb-outline" size={18} color={c.ai} />
            <Text numberOfLines={1} style={[type.body, { color: c.muted, flex: 1 }]}>
              {tip.title}
            </Text>
          </View>
        ) : null}
        <SeeAll />
      </Card>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  thinking: { alignItems: "center", paddingVertical: 28 },
});
