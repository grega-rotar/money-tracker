import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useInsets } from "../../components/ui";
import type { IoniconName } from "../../lib/category-style";
import { easings, useMotionEnabled } from "../../lib/motion";
import { useTheme } from "../../lib/theme";

/** M13: the active tab gets a soft pill behind a filled icon that fades and widens in. */
function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  const { colors: c } = useTheme();
  const motion = useMotionEnabled();
  const t = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    t.value = motion ? withTiming(focused ? 1 : 0, { duration: 200, easing: easings.out }) : focused ? 1 : 0;
  }, [focused, motion, t]);
  const pill = useAnimatedStyle(() => ({ opacity: t.value, width: 24 + 32 * t.value }));
  return (
    <View style={styles.iconWrap}>
      <Animated.View style={[styles.pill, { backgroundColor: c.primarySoft }, motion ? pill : { opacity: focused ? 1 : 0, width: 56 }]} />
      <Ionicons name={(focused ? name : `${name}-outline`) as IoniconName} size={22} color={focused ? c.primary : c.muted} />
    </View>
  );
}

function icon(name: string) {
  // eslint-disable-next-line react/display-name
  return ({ focused }: { focused: boolean }) => <TabIcon name={name} focused={focused} />;
}

export default function TabsLayout() {
  const { colors: c, scheme, elevation } = useTheme();
  const insets = useInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 2 },
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.outline,
          borderTopWidth: scheme === "dark" ? 0 : StyleSheet.hairlineWidth,
          height: 72 + insets.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(10, insets.bottom),
          ...elevation(2),
        },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarIconStyle: { width: 56, height: 30 },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions", tabBarIcon: icon("list") }} />
      <Tabs.Screen name="budgets" options={{ title: "Budgets", tabBarIcon: icon("pie-chart") }} />
      <Tabs.Screen name="accounts" options={{ title: "Accounts", tabBarIcon: icon("wallet") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings") }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 56, height: 30, alignItems: "center", justifyContent: "center" },
  pill: { position: "absolute", height: 30, borderRadius: 15 },
});
