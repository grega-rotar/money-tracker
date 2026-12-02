import { formatSignedMoney } from "@money/core";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useColors, type Colors } from "../lib/theme";
import { tabularNums } from "../lib/tokens";

/** Expenses in text colour with −, income green with +, transfers grey (PRD §8). */
export function amountColor(amount: number, isTransfer: boolean, c: Colors): string {
  return isTransfer ? c.transfer : amount > 0 ? c.income : c.text;
}

export function AmountText({
  amount,
  currency,
  isTransfer = false,
  style,
  testID,
}: {
  amount: number;
  currency: string;
  isTransfer?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const c = useColors();
  return (
    <Text testID={testID} numberOfLines={1} style={[tabularNums, style, { color: amountColor(amount, isTransfer, c), flexShrink: 0 }]}>
      {formatSignedMoney(amount, currency)}
    </Text>
  );
}
