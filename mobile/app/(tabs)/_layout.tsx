import { Tabs } from "expo-router";
import { InstallBanner } from "@/components/install-banner";
import { useSession } from "@/lib/supabase-auth";

import { AnimatedTabBar } from "@/components/native/AnimatedTabBar";

export default function TabsLayout() {
  const { session, loading } = useSession();
  return (
    <>
      <Tabs
        tabBar={(props) => <AnimatedTabBar {...props} />}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="calls" options={{ title: "Calls" }} />
        <Tabs.Screen name="wallet" options={{ title: "Wallet" }} />
        <Tabs.Screen name="multiplayer" options={{ title: "Multiplayer" }} />
        <Tabs.Screen name="leaderboard" options={{ title: "Leaderboard" }} />
        <Tabs.Screen name="account" options={{ title: "Account" }} />
      </Tabs>
      {!loading && session && <InstallBanner />}
    </>
  );
}
