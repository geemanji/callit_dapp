import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { readable } from '@/lib/layout';
import { useSession } from '@/lib/supabase-auth';

export default function MultiplayerScreen() {
  const { session, loading } = useSession();
  if (!loading && !session) return <Redirect href="/sign-in" />;
  return (
    <View className="flex-1 items-center justify-center px-margin bg-background" style={readable}>
      <Image source={require('../../assets/logo.png')} style={{ width: 96, height: 96, borderRadius: 22 }} contentFit="cover" accessibilityLabel="callit" />
      <Text className="mt-group text-center text-[22px] font-bold text-foreground">Coming soon</Text>
      <Text className="mt-stack text-center text-muted-foreground">Multiplayer sessions are coming soon. Challenge friends!</Text>
    </View>
  );
}
