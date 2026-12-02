import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

/**
 * The "Line M" app logo (PRD playful redesign §8.7), drawn from the same geometry as
 * `assets/brand/*.svg`. react-native-svg does not render `filter`, so the drop shadow is omitted.
 *
 * - `variant="full"`: the navy tile with the gradient M; the 1024 geometry at size ≥ 48, the 48 one below.
 * - `variant="mark"`: the small M only, no tile, so it sits directly on the surface.
 */
export function Logo({
  size = 64,
  variant = "full",
  decorative,
}: {
  size?: number;
  variant?: "full" | "mark";
  decorative?: boolean;
}) {
  // useId() can contain ":" or "«»", which break `url(#…)` references on web.
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const bgId = `logo-bg-grad-${uid}`;
  const mId = `logo-m-grad-${uid}`;
  const large = variant === "full" && size >= 48;

  const a11y = decorative
    ? ({ accessible: false, importantForAccessibility: "no-hide-descendants", "aria-hidden": true } as const)
    : ({ accessible: true, accessibilityRole: "image", accessibilityLabel: "Money Tracker" } as const);

  return (
    <View testID="app-logo" style={{ width: size, height: size }} {...a11y}>
      <Svg testID="logo-svg" width={size} height={size} viewBox={large ? "0 0 1024 1024" : "0 0 48 48"}>
        <Defs>
          <LinearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#0B1020" />
            <Stop offset="1" stopColor="#1A1F3D" />
          </LinearGradient>
          <LinearGradient id={mId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#6366F1" />
            <Stop offset="0.5" stopColor="#8B5CF6" />
            <Stop offset="1" stopColor="#22D3EE" />
          </LinearGradient>
        </Defs>
        {large ? (
          <>
            <Rect testID="logo-bg" x="0" y="0" width="1024" height="1024" fill={`url(#${bgId})`} />
            <Path
              testID="logo-m"
              d="M290 720 V340 L512 560 L734 340 V720"
              fill="none"
              stroke={`url(#${mId})`}
              strokeWidth="112"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle testID="logo-dot" cx="734" cy="340" r="56" fill="#22D3EE" />
          </>
        ) : (
          <>
            {variant === "full" ? (
              <Rect testID="logo-bg" x="0" y="0" width="48" height="48" rx="10" fill={`url(#${bgId})`} />
            ) : null}
            <Path
              testID="logo-m"
              d="M13.5 34 V16 L24 26.5 L34.5 16 V34"
              fill="none"
              stroke={`url(#${mId})`}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle testID="logo-dot" cx="34.5" cy="16" r="3" fill="#22D3EE" />
          </>
        )}
      </Svg>
    </View>
  );
}
