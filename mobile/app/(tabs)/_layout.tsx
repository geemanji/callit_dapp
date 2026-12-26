import { Tabs } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { stellar } from "@/utils/stellar-config";
import { InstallBanner } from "@/components/install-banner";
import { useSession } from "@/lib/supabase-auth";

import { AnimatedTabBar } from "@/components/native/AnimatedTabBar";

export default function TabsLayout() {
  const { session, loading } = useSession();
  const owner = session?.user.user_metadata?.setup_stellar === "device" ? session.user.id : undefined;
  useEffect(() => {
    if (!owner || loading || Platform.OS === "web" || !stellar.testnet) return;
    void import("@/lib/device-account")
      .then(({ setupDeviceAccount }) => setupDeviceAccount(owner))
      .catch(() => {
        // The wallet screen retries interrupted setup with the same device key.
      });
  }, [owner, loading]);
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
