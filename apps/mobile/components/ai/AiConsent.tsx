import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { useAiConsent } from "../../lib/queries";
import { useColors } from "../../lib/theme";
import { type } from "../../lib/tokens";
import { AiMark } from "../brand/AiMark";
import { Badge } from "../Badge";
import { Button, Card, ErrorText } from "../ui";

export const CONSENT_COPY =
  "To read files and explain your spending, Money Tracker sends the file or a summary of your spending (totals per category and merchant, no account numbers) to Claude by Anthropic.";

/**
 * First use of any AI feature: one card that says what leaves the server, with
 * "Allow" (POST /ai/consent) and an optional "Not now".
 */
export function AiConsent({ title, onAllowed, onNotNow }: { title: string; onAllowed?: () => void; onNotNow?: () => void }) {
  const c = useColors();
  const consent = useAiConsent();
  return (
    <Card testID="ai-consent" style={{ backgroundColor: c.aiSoft }}>
      <View style={styles.row}>
        <AiMark size={24} decorative />
        <Text accessibilityRole="header" style={[type.headline, { color: c.text, flex: 1 }]}>
          {title}
        </Text>
        <Badge label="AI" tone="ai" />
      </View>
      <Text style={[type.body, { color: c.text }]}>{CONSENT_COPY}</Text>
      <View style={styles.row}>
        <Ionicons name="lock-closed-outline" size={16} color={c.muted} />
        <Text style={[type.caption, { color: c.muted, flex: 1 }]}>Nothing is saved until you check it. You can stop using it any time.</Text>
      </View>
      {consent.isError ? <ErrorText>{consent.error.message}</ErrorText> : null}
      <Button title="Allow" icon="checkmark" loading={consent.isPending} onPress={() => consent.mutate(undefined, { onSuccess: () => onAllowed?.() })} />
      {onNotNow ? <Button title="Not now" variant="ghost" onPress={onNotNow} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
