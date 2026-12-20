import { Image } from "expo-image";
import { Redirect } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { WalletBadge } from "@/components/WalletBadge";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { useSession } from "@/lib/supabase-auth";

export default function CallsScreen() {
  const { session, loading } = useSession();
  const insets = useSafeAreaInsets();
  if (!loading && !session) return <Redirect href="/sign-in" />;
  return (
    <View className="flex-1 bg-background">
      {/* Wallet badge row */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, alignItems: "flex-end" }}>
        <WalletBadge />
      </View>
      <View className="flex-1 items-center justify-center px-margin" style={readable}>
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
          Quiz calls are coming soon. Stay tuned!
        </Text>
      </View>
    </View>
  );
}
