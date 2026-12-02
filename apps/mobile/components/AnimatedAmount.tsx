import { formatMoney, formatSignedMoney } from "@money/core";
import { useEffect, useRef, useState } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { durations, useMotionEnabled } from "../lib/motion";
import { tabularNums } from "../lib/tokens";

/**
 * M4: a money amount that counts from its previous value (0 on first mount) to the new
 * one. Screen readers only ever hear the final value. With motion off it is plain text.
 */
export function AnimatedAmount({
  value,
  currency,
  signed,
  style,
  duration = durations.count,
  testID,
  maxFontSizeMultiplier,
}: {
  value: number;
  currency: string;
  signed?: boolean;
  style?: StyleProp<TextStyle>;
  duration?: number;
  testID?: string;
  maxFontSizeMultiplier?: number;
}) {
  const motion = useMotionEnabled();
  const format = (v: number) => (signed ? formatSignedMoney(v, currency) : formatMoney(v, currency));
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    if (!motion) return;
    const start = from.current;
    const d = mounted.current ? Math.min(duration, durations.countMonth) : duration;
    mounted.current = true;
    if (start === value) return;
    let raf = 0;
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / d);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(start + (value - start) * eased);
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, motion, duration]);
  const final = format(value);
  return (
    <Text testID={testID} accessibilityLabel={final} maxFontSizeMultiplier={maxFontSizeMultiplier} style={[tabularNums, style]}>
      {motion ? format(shown) : final}
    </Text>
  );
}
