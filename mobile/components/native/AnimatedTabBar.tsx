import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

// ─── Types ───────────────────────────────────────────────────────────────────

interface TabConfig {
  name: string;
  label: string;
  sfSymbol: string;
  emoji: string;
}

// ─── Tab definitions ─────────────────────────────────────────────────────────

const TABS: TabConfig[] = [
  { name: "index", label: "Home", sfSymbol: "house", emoji: "🏠" },
  { name: "calls", label: "Calls", sfSymbol: "phone", emoji: "📞" },
  { name: "wallet", label: "Wallet", sfSymbol: "creditcard", emoji: "💳" },
  { name: "multiplayer", label: "Multiplayer", sfSymbol: "person.2", emoji: "🎮" },
  { name: "leaderboard", label: "Leaderboard", sfSymbol: "trophy", emoji: "🏆" },
  { name: "account", label: "Account", sfSymbol: "person.circle", emoji: "👤" },
];

// ─── Colours ─────────────────────────────────────────────────────────────────

const BG = "#05070b";
const BORDER = "#232a34";
const PILL_COLOR = "#eef20a";
const ACTIVE_FG = "#0a0c05";
const INACTIVE_FG = "#9aa3ad";
const ICON_SIZE = 22;
const PILL_HEIGHT = 36;
const PILL_RADIUS = 18;
const PILL_H_PAD = 12;
const ICON_PILL_W = ICON_SIZE + PILL_H_PAD * 2;
const LABEL_FONT = 13;

// ─── TabIcon helper ──────────────────────────────────────────────────────────

interface TabIconProps {
  tab: TabConfig;
  active: boolean;
}

function TabIcon({ tab, active }: TabIconProps) {
  const tint = active ? ACTIVE_FG : INACTIVE_FG;

  if (Platform.OS === "ios") {
    return (
      <SymbolView
        name={tab.sfSymbol as never}
        size={ICON_SIZE}
        tintColor={tint}
        style={{ width: ICON_SIZE, height: ICON_SIZE }}
      />
    );
  }

  return (
    <Text style={{ fontSize: ICON_SIZE, lineHeight: ICON_SIZE + 2, color: tint }}>{tab.emoji}</Text>
  );
}

// ─── Single animated tab item ────────────────────────────────────────────────

interface TabItemProps {
  tab: TabConfig;
  isActive: boolean;
  onPress: () => void;
}

function TabItem({ tab, isActive, onPress }: TabItemProps) {
  const progress = useSharedValue(isActive ? 1 : 0);

  // Drive animation whenever active state changes.
  if (isActive && progress.value < 1) {
    progress.value = withSpring(1, { damping: 20, stiffness: 200 });
  } else if (!isActive && progress.value > 0) {
    progress.value = withSpring(0, { damping: 20, stiffness: 200 });
  }

  // Approximate label width: ~8px per character.
  const labelWidth = tab.label.length * 8;
  const expandedWidth = ICON_PILL_W + labelWidth;

  const pillStyle = useAnimatedStyle(() => ({
    width: withSpring(progress.value > 0.5 ? expandedWidth : ICON_PILL_W, {
      damping: 20,
      stiffness: 200,
    }),
  }));

  const labelOpacity = useAnimatedStyle(() => ({
    opacity: withTiming(progress.value, { duration: 150 }),
  }));

  const labelTranslate = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: withSpring(progress.value > 0.5 ? 0 : -6, { damping: 20, stiffness: 200 }),
      },
    ],
  }));

  return (
    <Pressable
      onPress={onPress}
      style={styles.tabCell}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={tab.label}
    >
      {isActive ? (
        <Animated.View style={[styles.pill, pillStyle]}>
          <TabIcon tab={tab} active />
          <Animated.View style={[styles.labelWrapper, labelOpacity, labelTranslate]}>
            <Text style={styles.labelText} numberOfLines={1}>
              {tab.label}
            </Text>
          </Animated.View>
        </Animated.View>
      ) : (
        <View style={styles.inactiveIcon}>
          <TabIcon tab={tab} active={false} />
        </View>
      )}
    </Pressable>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AnimatedTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, index) => {
        const descriptor = descriptors[route.key];
        const isActive = state.index === index;

        const tabConfig =
          TABS.find((t) => t.name === route.name) ??
          ({
            name: route.name,
            label: descriptor?.options?.title ?? route.name,
            sfSymbol: "questionmark",
            emoji: "?",
          } as TabConfig);

        const onPress = () => navigateToTab(route.key);

        return <TabItem key={route.key} tab={tabConfig} isActive={isActive} onPress={onPress} />;
      })}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER,
    height: 56 + StyleSheet.hairlineWidth,
    alignItems: "center",
  },
  tabCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_RADIUS,
    backgroundColor: PILL_COLOR,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: PILL_H_PAD,
    overflow: "hidden",
  },
  inactiveIcon: {
    alignItems: "center",
    justifyContent: "center",
    width: ICON_PILL_W,
    height: PILL_HEIGHT,
  },
  labelWrapper: {
    marginLeft: 6,
    overflow: "hidden",
  },
  labelText: {
    color: ACTIVE_FG,
    fontSize: LABEL_FONT,
    fontWeight: "bold",
    includeFontPadding: false,
  },
});
