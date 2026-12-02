import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { PlatformPressable } from "expo-router/react-navigation";
import { createContext, useContext, useEffect, useRef, type ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from "react-native-reanimated";
import { useInsets } from "../../components/ui";
import type { IoniconName } from "../../lib/category-style";
import { haptics, springs, useMotionEnabled } from "../../lib/motion";
import { useTheme } from "../../lib/theme";
import { type } from "../../lib/tokens";

/**
 * Whether the tab button around an icon is the selected tab. The tab bar renders every
 * icon twice (an active and an inactive copy, cross-faded by opacity), so the `focused`
 * argument of `tabBarIcon` says which copy is drawing, not which tab is selected.
 */
const TabSelected = createContext<boolean | undefined>(undefined);

type TabButtonProps = ComponentProps<typeof PlatformPressable>;

/** The default tab button, plus a selection haptic when an unselected tab is pressed. */
function TabButton(props: TabButtonProps) {
  const selected = Boolean(props["aria-selected"]);
  const { onPress } = props;
  return (
    <TabSelected.Provider value={selected}>
      <PlatformPressable
        {...props}
        // The stock vertical tab has 5 px padding, which squeezes the 14 px label under the
        // 32 px icon inside the 64 px bar (the label rendered 4 px tall on web).
        style={[props.style, styles.button]}
        onPress={(e) => {
          if (!selected) haptics.selection();
          onPress?.(e);
        }}
      />
    </TabSelected.Provider>
  );
}

/** PRD UI-006: the selected tab gets a 56×32 `primarySoft` pill behind a filled icon that bounces in. */
function TabIcon({ name, tab, focused }: { name: string; tab: string; focused: boolean }) {
  const { colors: c } = useTheme();
  const motion = useMotionEnabled();
  const selected = useContext(TabSelected) ?? focused;
  const active = focused && selected;
  const scale = useSharedValue(1);
  const wasSelected = useRef(selected);
  useEffect(() => {
    if (focused && selected && !wasSelected.current && motion) {
      scale.value = withSequence(withSpring(1.18, springs.bounce), withSpring(1, springs.bounce));
    }
    wasSelected.current = selected;
  }, [focused, selected, motion, scale]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <View style={styles.iconWrap}>
      {active ? <View testID={`tab-pill-${tab}`} style={[styles.pill, { backgroundColor: c.primarySoft }]} /> : null}
      <Animated.View style={bounce}>
        <Ionicons
          testID={`tab-icon-${tab}${focused ? "" : "-outline"}`}
          name={(focused ? name : `${name}-outline`) as IoniconName}
          size={26}
          color={focused ? c.primary : c.muted}
        />
      </Animated.View>
    </View>
  );
}

function TabLabel({ focused, children }: { focused: boolean; children: string }) {
  const { colors: c } = useTheme();
  const { maxFontSizeMultiplier, ...style } = type.tabLabel;
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      numberOfLines={1}
      style={[style, styles.label, { color: focused ? c.primaryText : c.muted }, focused && styles.labelActive]}
    >
      {children}
    </Text>
  );
}

function icon(name: string, tab: string) {
  // eslint-disable-next-line react/display-name
  return ({ focused }: { focused: boolean }) => <TabIcon name={name} tab={tab} focused={focused} />;
}

export default function TabsLayout() {
  const { colors: c } = useTheme();
  const insets = useInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primaryText,
        tabBarInactiveTintColor: c.muted,
        tabBarLabel: ({ focused, children }) => <TabLabel focused={focused}>{children}</TabLabel>,
        tabBarButton: (props) => <TabButton {...(props as TabButtonProps)} />,
        tabBarStyle: {
          minHeight: 64 + insets.bottom,
          backgroundColor: c.surface,
          borderTopWidth: 2,
          borderTopColor: c.outline,
          paddingTop: 6,
          paddingBottom: Math.max(6, insets.bottom),
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarIconStyle: { width: 56, height: 32 },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home", "home") }} />
      <Tabs.Screen name="transactions" options={{ title: "Transactions", tabBarIcon: icon("list", "transactions") }} />
      <Tabs.Screen name="budgets" options={{ title: "Budgets", tabBarIcon: icon("pie-chart", "budgets") }} />
      <Tabs.Screen name="accounts" options={{ title: "Accounts", tabBarIcon: icon("wallet", "accounts") }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: icon("settings", "settings") }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 0 },
  iconWrap: { width: 56, height: 32, alignItems: "center", justifyContent: "center" },
  pill: { position: "absolute", width: 56, height: 32, borderRadius: 16 },
  label: { marginTop: 4, textAlign: "center" },
  // tabLabel is Bold 700; the selected tab's label is ExtraBold 800 (PRD §8.3).
  labelActive: { fontFamily: type.headline.fontFamily },
});
