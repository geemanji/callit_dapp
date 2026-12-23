import { LoadingScreen } from "@/components/LoadingScreen";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { TopicChips, TOPICS } from "@/components/TopicChips";
import { getMe, updateProfile, type GetMeOutput, type UpdateProfileInput } from "@/lib/api.gen";
import { formatCents } from "@/lib/money";
import { apiErrorText } from "@/lib/session";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { WalletBadge } from "@/components/WalletBadge";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signOut, useSession } from "@/lib/supabase-auth";

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, loading } = useSession();

  if (!session) return loading ? <LoadingScreen /> : <Redirect href="/sign-in" />;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        ...readable,
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: insets.bottom + 32,
      }}
    >
      {/* Wallet badge */}
      <View style={{ alignItems: "flex-end", marginBottom: 8 }}>
        <WalletBadge />
      </View>

      <Profile key={session.user.id} />
      <Button variant="ghost" className="mt-group" onPress={() => router.push("/terms")}>
        Terms and Conditions
      </Button>
      <Button
        variant="tinted"
        className="mt-group"
        onPress={async () => {
          await signOut();
          router.replace("/sign-in");
        }}
      >
        Sign out
      </Button>
    </ScrollView>
  );
}

function Profile() {
  const [profile, setProfile] = useState<GetMeOutput>();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    getMe()
      .then((result) => {
        if (active) setProfile(result);
      })
      .catch((reason) => {
        if (active) setError(apiErrorText(reason, "Could not load profile."));
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (!profile)
    return error ? (
      <View>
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
    ) : (
      <Text>Loading profile…</Text>
    );

  async function save(previous: GetMeOutput, change: UpdateProfileInput) {
    if (saving) return;
    setSaving(true);
    setError("");
    if (change.displayName !== undefined) setDraft(null);
    setProfile({ ...previous, ...change });
    try {
      setProfile(await updateProfile(change));
    } catch (reason) {
      setProfile(previous);
      setError(apiErrorText(reason, "Could not save changes."));
    } finally {
      setSaving(false);
    }
  }
  const accuracy = profile.played ? Math.round((100 * profile.correct) / profile.played) : 0;
  return (
    <View className="gap-4">
      <Text variant="title">Account</Text>
      <View className="rounded-card bg-card p-inset gap-2">
        {draft === null ? (
          <View className="flex-row items-center">
            <Text variant="subtitle" className="flex-1">
              {profile.displayName}
            </Text>
            <Button
              variant="tinted"
              disabled={saving}
              onPress={() => setDraft(profile.displayName)}
            >
              Edit
            </Button>
          </View>
        ) : (
          <>
            <TextInput
              autoFocus
              accessibilityLabel="Display name"
              maxLength={24}
              value={draft}
              onChangeText={setDraft}
              className="rounded-xl bg-background p-3 text-foreground"
            />
            <Text variant="caption">Use 2–24 characters.</Text>
            <View className="flex-row gap-2">
              <Button
                disabled={saving || draft.trim().length < 2}
                onPress={() => save(profile, { displayName: draft.trim() })}
              >
                Save
              </Button>
              <Button variant="ghost" onPress={() => setDraft(null)}>
                Cancel
              </Button>
            </View>
          </>
        )}
        <Text variant="caption">{profile.email}</Text>
      </View>
      {saving && <Text variant="caption">Saving…</Text>}
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
      <Text variant="subtitle">Favourite topics</Text>
      <View pointerEvents={saving ? "none" : "auto"}>
        <TopicChips
          multiSelect
          selectedTopics={profile.topics}
          onToggle={(topic) => {
            const topics = TOPICS.map((t) => t.id).filter((id) =>
              id === topic ? !profile.topics.includes(id) : profile.topics.includes(id),
            );
            void save(profile, { topics });
          }}
        />
      </View>
      <View className="rounded-card bg-card p-inset gap-2">
        <Text variant="subtitle">Lifetime stats</Text>
        <Text>
          {profile.played} calls played · {profile.correct} correct
        </Text>
        <Text>Accuracy {accuracy}%</Text>
        <Text className="text-primary font-bold">
          Total winnings {formatCents(profile.wonCents)}
        </Text>
      </View>
    </View>
  );
}
