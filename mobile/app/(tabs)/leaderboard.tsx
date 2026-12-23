import { LoadingScreen } from "@/components/LoadingScreen";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getLeaderboard, type GetLeaderboardInput, type GetLeaderboardOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatCents } from "@/lib/money";
import { apiErrorText } from "@/lib/session";
import { useSession } from "@/lib/supabase-auth";

export default function LeaderboardScreen() {
  const { session, loading } = useSession();
  const [period, setPeriod] = useState<GetLeaderboardInput["period"]>("week");
  const insets = useSafeAreaInsets();
  if (!session) return loading ? <LoadingScreen /> : <Redirect href="/sign-in" />;
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        ...readable,
        padding: 20,
        paddingBottom: insets.bottom + 32,
        gap: 16,
      }}
    >
      <Text variant="title">Leaderboard</Text>
      <View className="flex-row gap-2">
        {(["week", "all"] as const).map((value) => (
          <Button
            key={value}
            className="flex-1"
            accessibilityState={{ selected: period === value }}
            variant={period === value ? "default" : "tinted"}
            onPress={() => setPeriod(value)}
          >
            {value === "week" ? "Weekly" : "All time"}
          </Button>
        ))}
      </View>
      <Rankings key={session.user.id + period} period={period} />
    </ScrollView>
  );
}

function Rankings({ period }: GetLeaderboardInput) {
  const [entries, setEntries] = useState<GetLeaderboardOutput["entries"]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    getLeaderboard({ period })
      .then((result) => {
        if (active) setEntries(result.entries);
      })
      .catch((reason) => {
        if (active) setError(apiErrorText(reason, "Could not load rankings."));
      });
    return () => {
      active = false;
    };
  }, [period, attempt]);
  if (error)
    return (
      <View className="gap-3">
        <Text accessibilityRole="alert">{error}</Text>
        <Button
          onPress={() => {
            setError("");
            retry((n) => n + 1);
          }}
        >
          Retry
        </Button>
      </View>
    );
  if (!entries)
    return (
      <View accessible accessibilityLabel="Loading rankings" className="gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <View key={i} className="h-20 rounded-card bg-card" />
        ))}
      </View>
    );
  if (!entries.length) return <Text variant="caption">No calls recorded for this period yet.</Text>;
  return (
    <View className="gap-3">
      {entries.map((entry, index) => (
        <View
          key={index}
          className={
            entry.isMe
              ? "flex-row items-center gap-3 rounded-card border border-primary bg-primary/10 p-inset"
              : "flex-row items-center gap-3 rounded-card bg-card p-inset"
          }
        >
          <Text variant="subtitle">#{entry.rank}</Text>
          <View className="flex-1">
            <Text className="font-semibold">
              {entry.name}
              {entry.isMe ? " (you)" : ""}
            </Text>
            <Text variant="caption">
              {entry.correct} correct · {entry.played} played
            </Text>
          </View>
          <Text className="font-bold text-primary">{formatCents(entry.wonCents)}</Text>
        </View>
      ))}
    </View>
  );
}
