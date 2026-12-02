import { useId, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useColors } from "../../lib/theme";
import { radius } from "../../lib/tokens";

const BORDER = 2;

/**
 * A card with a 2 px AI gradient border (PRD UI-013): an SVG rounded rect filled with
 * `aiFrom` → `aiTo` at 135° sits behind a `surface` face inset by 2 px, so no layout
 * measuring is needed. The gradient is decorative.
 */
export function AiGradientBorder({
  children,
  testID,
  faceStyle,
}: {
  children: ReactNode;
  testID?: string;
  faceStyle?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  // useId() can contain ":" or "«»", which break `url(#…)` references on web.
  const gradId = `ai-border-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  return (
    <View testID={testID} style={styles.wrap}>
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      >
        <Svg testID="ai-gradient-border" width="100%" height="100%">
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c.aiFrom} />
              <Stop offset="1" stopColor={c.aiTo} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            rx={radius.lg}
            ry={radius.lg}
            fill={`url(#${gradId})`}
          />
        </Svg>
      </View>
      <View
        testID={testID ? `${testID}-face` : undefined}
        style={[styles.face, { backgroundColor: c.surface }, faceStyle]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg },
  face: {
    margin: BORDER,
    borderRadius: radius.lg - BORDER,
    padding: 20 - BORDER,
    gap: 12,
  },
});
