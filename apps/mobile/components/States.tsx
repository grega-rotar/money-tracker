import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../lib/theme";
import { Body, Button } from "./ui";

/** Skeleton rows while a list loads (no full-screen spinner). */
export function SkeletonRows({ count = 5 }: { count?: number }) {
  const c = useColors();
  return (
    <View accessibilityLabel="Loading" style={{ gap: 10 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.skeleton, { backgroundColor: c.surface }]} />
      ))}
    </View>
  );
}

export function InlineRetry({ what, onRetry }: { what: string; onRetry: () => void }) {
  const c = useColors();
  return (
    <View style={styles.row}>
      <Text style={{ color: c.danger, fontSize: 15 }}>Couldn&apos;t load {what}.</Text>
      <Text accessibilityRole="button" onPress={onRetry} style={{ color: c.primary, fontWeight: "600", fontSize: 15 }}>
        Retry
      </Text>
    </View>
  );
}

export function EmptyState({ message, action, onAction }: { message: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <Body muted>{message}</Body>
      {action && onAction ? <Button title={action} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { height: 52, borderRadius: 10 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  empty: { gap: 12, paddingVertical: 24, alignItems: "flex-start" },
});
