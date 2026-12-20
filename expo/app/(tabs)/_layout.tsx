import { Tabs } from "expo-router";
import { SymbolView } from "expo-symbols";

import { usePlatformTabsOptions } from "@/components/native/tabsOptions";

export default function TabsLayout() {
  const tabsOptions = usePlatformTabsOptions();

  return (
    <Tabs
      {...(tabsOptions as object)}
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: '#05070b', borderTopColor: '#232a34' },
        tabBarActiveTintColor: '#eef20a',
        tabBarInactiveTintColor: '#9aa3ad',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <SymbolView name="house" size={size ?? 24} tintColor={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="calls"
        options={{
          title: "Calls",
          tabBarIcon: ({ color, size }) => (
            <SymbolView name="phone" size={size ?? 24} tintColor={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "Wallet",
          tabBarIcon: ({ color, size }) => (
            <SymbolView name="creditcard" size={size ?? 24} tintColor={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: "Leaderboard",
          tabBarIcon: ({ color, size }) => (
            <SymbolView name="trophy" size={size ?? 24} tintColor={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, size }) => (
            <SymbolView name="person.circle" size={size ?? 24} tintColor={color} />
          ),
        }}
      />
    </Tabs>
  );
}
