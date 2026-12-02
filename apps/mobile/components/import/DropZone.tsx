import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { PickedFile } from "../../lib/smart-import";
import { MAX_FILE_MB } from "../../lib/smart-import";
import { useColors } from "../../lib/theme";
import { radius, type } from "../../lib/tokens";
import { PressableScale } from "../motion";

/**
 * The big "Choose a file" target. On web it also takes a dropped file: the border turns
 * primary while something is dragged over it.
 */
export function DropZone({ onPress, onDrop }: { onPress: () => void; onDrop: (f: PickedFile) => void }) {
  const c = useColors();
  const ref = useRef<unknown>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const over = (e: DragEvent) => {
      e.preventDefault();
      setDragging(true);
    };
    const leave = () => setDragging(false);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) onDrop({ name: file.name, size: file.size, mimeType: file.type, file });
    };
    el.addEventListener("dragover", over);
    el.addEventListener("dragleave", leave);
    el.addEventListener("drop", drop);
    return () => {
      el.removeEventListener("dragover", over);
      el.removeEventListener("dragleave", leave);
      el.removeEventListener("drop", drop);
    };
  }, [onDrop]);

  return (
    <View ref={ref as never}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Choose a file"
        onPress={onPress}
        scaleTo={0.98}
        style={[
          styles.zone,
          { borderColor: dragging ? c.primary : c.outline, backgroundColor: dragging ? c.primarySoft : c.surface },
        ]}
      >
        <View style={[styles.icon, { backgroundColor: c.primarySoft }]}>
          <Ionicons name="cloud-upload-outline" size={36} color={c.primary} />
        </View>
        <Text style={[type.headline, { color: c.text }]}>{dragging ? "Drop it here" : "Choose a file"}</Text>
        <Text style={[type.caption, { color: c.muted }]}>{`CSV, PDF or a photo · up to ${MAX_FILE_MB} MB`}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    minHeight: 180,
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 20,
  },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 4 },
});
