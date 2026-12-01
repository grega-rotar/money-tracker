import { StyleSheet, Text, View } from "react-native";
import { useColors } from "../../lib/theme";

export default function LoginScreen() {
  const c = useColors();
  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        Log in to Money Tracker
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, justifyContent: "center" },
  title: { fontSize: 26, fontWeight: "700", marginBottom: 24 },
});
