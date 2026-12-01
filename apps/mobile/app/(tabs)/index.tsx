import { Text, View } from "react-native";
import { useColors } from "../../lib/theme";

export default function HomeScreen() {
  const c = useColors();
  return (
    <View style={{ flex: 1, padding: 24, backgroundColor: c.background }}>
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: 24, fontWeight: "700" }}>
        Home
      </Text>
    </View>
  );
}
