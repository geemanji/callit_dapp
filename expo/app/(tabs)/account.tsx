import { Redirect, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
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

  if (!loading && !session) return <Redirect href="/sign-in" />;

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

      <View className="rounded-card bg-card p-inset">
        <Text className="text-sm text-muted-foreground">Signed in as</Text>
        <Text className="mt-inline text-[17px] font-semibold text-foreground">
          {session?.user.email ?? " "}
        </Text>
      </View>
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
