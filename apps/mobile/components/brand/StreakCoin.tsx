import { View } from "react-native";
import Svg, { Ellipse, Line } from "react-native-svg";
import { useColors } from "../../lib/theme";

const COINS = [
  { id: "streak-coin-bottom", cy: "13" },
  { id: "streak-coin-middle", cy: "9.5" },
  { id: "streak-coin-top", cy: "6" },
] as const;

/**
 * The streak glyph (PRD playful redesign §8.6): a stack of three coins drawn from the
 * logo-small coin, the top one carrying the slot. Never a flame. Always decorative: the
 * chip around it carries the label.
 *
 * - `solid` (logged today, on a Gold face): coins filled `onGold`, separated by a thin
 *   Gold edge so the stack reads as three coins; the slot is cut in Gold.
 * - `outline` (not logged yet): coins stroked `goldText` 1.5, no fill.
 */
export function StreakCoin({ variant, size = 18 }: { variant: "solid" | "outline"; size?: number }) {
  const c = useColors();
  const solid = variant === "solid";
  return (
    <View
      testID="streak-coin"
      style={{ width: size, height: size }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      {...({ dataSet: { variant } } as object)}
    >
      <Svg testID="streak-coin-svg" width={size} height={size} viewBox="0 0 18 18">
        {COINS.map((coin) => (
          <Ellipse
            key={coin.id}
            testID={coin.id}
            cx="9"
            cy={coin.cy}
            rx="7"
            ry="2.5"
            {...(solid ? { fill: c.onGold, stroke: c.gold, strokeWidth: "1" } : { fill: "none", stroke: c.goldText, strokeWidth: "1.5" })}
          />
        ))}
        <Line
          testID="streak-coin-slot"
          x1="6.5"
          y1="6"
          x2="11.5"
          y2="6"
          stroke={solid ? c.gold : c.goldText}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}
