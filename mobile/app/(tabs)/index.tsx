import { LoadingScreen } from "@/components/LoadingScreen";
import { Image } from "expo-image";
import { Redirect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderActions } from "@/components/native";
import { WalletBadge } from "@/components/WalletBadge";
import { SportsbookFrame } from "@/components/sportsbook-frame";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { openSportsbook } from "@/lib/api.gen";
import { useFeatureFlag } from "@/lib/features";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { useSession } from "@/lib/supabase-auth";

type Sportsbook =
  | { kind: "opening" }
  | { kind: "open"; url: string; practice: boolean }
  | { kind: "notConnected" }
  | { kind: "failed" }
  | { kind: "noBackend" };

const messages = {
  notConnected: {
    title: "The sportsbook isn't open yet",
    body: "callit is still being connected to its sportsbook. Check back soon.",
  },
  failed: {
    title: "The sportsbook didn't load",
    body: "Check your connection and try again.",
  },
  noBackend: {
    title: "Not available here",
    body: "The sportsbook can't be reached from this copy of callit.",
  },
};

export default function SportsbookScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();
  const [sportsbook, setSportsbook] = useState<Sportsbook>({ kind: "opening" });
  const signedIn = Boolean(session);
  const sportsbookEnabled = useFeatureFlag("sportsbook");

  const open = useCallback(async () => {
    setSportsbook({ kind: "opening" });
    try {
      const result = await openSportsbook();
      setSportsbook(
        result.connected && result.url
          ? { kind: "open", url: result.url, practice: result.practice }
          : { kind: "notConnected" },
      );
    } catch (error) {
      setSportsbook({ kind: error instanceof BackendUnavailableError ? "noBackend" : "failed" });
    }
  }, []);

  useEffect(() => {
    if (signedIn) void open();
  }, [signedIn, open]);

  if (loading) return <LoadingScreen />;
  if (!session) return <Redirect href="/sign-in" />;

  if (!sportsbookEnabled) {
    return (
      <View className="flex-1 items-center justify-center px-margin bg-background" style={readable}>
        <Image
          source={require("../../assets/logo.png")}
          style={{ width: 96, height: 96, borderRadius: 22 }}
          contentFit="cover"
          accessibilityLabel="callit"
        />
        <Text className="mt-group text-center text-[22px] font-bold text-foreground">
          Coming soon
        </Text>
        <Text className="mt-stack text-center text-muted-foreground">
          The sportsbook is coming soon. Stay tuned!
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <HeaderActions
        actions={[
          { icon: "person.circle", label: "Account", onPress: () => router.push("/account") },
        ]}
      />
      {/* Wallet balance — tap to open wallet screen */}
      <View className="px-margin pb-stack" style={{ alignItems: "flex-end" }}>
        <WalletBadge />
      </View>
      {sportsbook.kind === "open" ? (
        <>
          {sportsbook.practice ? (
            <View className="bg-card px-margin py-stack">
              <Text className="text-center text-sm text-muted-foreground">
                Practice mode: bets use play money
              </Text>
            </View>
          ) : null}
          <View className="flex-1" style={{ paddingBottom: insets.bottom }}>
            <SportsbookFrame
              url={sportsbook.url}
              onError={() => setSportsbook({ kind: "failed" })}
            />
          </View>
        </>
      ) : sportsbook.kind === "opening" ? (
        <Opening />
      ) : (
        <View className="flex-1 items-center justify-center px-margin" style={readable}>
          <Image
            source={require("../../assets/logo.png")}
            style={{ width: 96, height: 96, borderRadius: 22 }}
            contentFit="cover"
            accessibilityLabel="callit"
          />
          <Text className="mt-group text-center text-[22px] font-bold text-foreground">
            {messages[sportsbook.kind].title}
          </Text>
          <Text className="mt-stack text-center text-muted-foreground">
            {messages[sportsbook.kind].body}
          </Text>
          {sportsbook.kind === "noBackend" ? null : (
            <Button className="mt-group self-stretch" onPress={() => void open()}>
              Try again
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

/** The shape of the sportsbook while it opens: sports across the top, then matches with their three prices. */
function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View className="flex-1 px-margin pt-inset" accessibilityLabel="Opening the sportsbook">
      <View className="flex-row gap-stack">
        {[72, 96, 64, 88].map((width, index) => (
          <View key={index} className="h-[36px] rounded-control bg-muted" style={{ width }} />
        ))}
      </View>
      <Text className="mt-inset min-h-[20px] text-sm text-muted-foreground">
        {slow ? "Opening the sportsbook…" : ""}
      </Text>
      {[0, 1, 2, 3, 4].map((row) => (
        <View key={row} className="mt-item rounded-card bg-card p-inset">
          <View className="h-[14px] w-3/5 rounded-control bg-muted" />
          <View className="mt-stack h-[14px] w-2/5 rounded-control bg-muted" />
          <View className="mt-item flex-row gap-stack">
            {[0, 1, 2].map((price) => (
              <View key={price} className="h-[44px] flex-1 rounded-control bg-muted" />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
