import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { dismissCelebration, useCelebration, type Celebration } from "../lib/celebrate";
import { useColors } from "../lib/theme";
import { type } from "../lib/tokens";
import { BottomSheet } from "./BottomSheet";
import { Clink } from "./brand/Clink";
import { Confetti } from "./brand/Confetti";
import { Button } from "./ui";

/**
 * A milestone celebration (PRD playful redesign §8.6, FR-10): a sheet with no title bar,
 * Clink cheering at 140, the title, the body and one `Nice` button, with a burst of
 * confetti over it when motion is enabled.
 */
export function CelebrationSheet({
  visible,
  title,
  body,
  onClose,
}: {
  visible: boolean;
  title: string;
  body: string;
  onClose: () => void;
}) {
  const c = useColors();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      testID="celebration"
      overlay={visible ? <Confetti /> : null}
      footer={<Button title="Nice" size="lg" onPress={onClose} />}
    >
      <View style={styles.body}>
        <Clink mood="cheer" size={140} />
        <Text accessibilityRole="header" maxFontSizeMultiplier={type.title1.maxFontSizeMultiplier} style={[type.title1, styles.center, { color: c.text }]}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={type.body.maxFontSizeMultiplier} style={[type.body, styles.center, { color: c.muted }]}>
          {body}
        </Text>
      </View>
    </BottomSheet>
  );
}

/** Shows the celebration opened with `celebrate()` (lib/celebrate). Mounted once in the root layout. */
export function CelebrationHost() {
  const current = useCelebration();
  // Keep the last copy while the sheet animates closed, so the text does not blank.
  const [last, setLast] = useState<Celebration | null>(current);
  if (current && current !== last) setLast(current);
  const shown = current ?? last;
  return (
    <CelebrationSheet
      key={shown?.key}
      visible={current !== null}
      title={shown?.title ?? ""}
      body={shown?.body ?? ""}
      onClose={dismissCelebration}
    />
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: 12, paddingTop: 8 },
  center: { textAlign: "center" },
});
