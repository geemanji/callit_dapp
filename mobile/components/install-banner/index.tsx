import { Image } from 'expo-image';
import { useState, useEffect } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/ui/Text';

// TODO: replace with APK URL
const ANDROID_APK_URL = '#';
// TODO: replace with App Store URL
const IOS_APP_STORE_URL = '#';

export function InstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      if (sessionStorage.getItem('callit_banner_dismissed')) return;
      setVisible(true);
    } catch {
      // sessionStorage unavailable
    }
  }, []);

  if (Platform.OS !== 'web' || !visible) return null;

  const dismiss = () => {
    try { sessionStorage.setItem('callit_banner_dismissed', '1'); } catch {}
    setVisible(false);
  };

  return (
    <View
      style={{// @ts-ignore — 'fixed' is valid on web
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#10141b',
        borderTopWidth: 1,
        borderTopColor: 'rgba(238,242,10,0.2)',
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
        zIndex: 9999,}}
    >
      <Image
        source={require('../../assets/icon.png')}
        style={{width: 40, height: 40, borderRadius: 10}}
        contentFit="cover"
      />
      <View style={{flex: 1}}>
        <Text className="text-sm font-bold text-white">Get the callit app</Text>
        <Text className="text-xs text-muted-foreground">Better on your phone</Text>
      </View>
      <View style={{flexDirection: 'row', gap: 8}}>
        <Pressable
          onPress={() => void Linking.openURL(ANDROID_APK_URL)}
          style={{backgroundColor: '#1e2530',
            borderRadius: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,}}
        >
          <Text className="text-xs font-medium text-white">Android</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openURL(IOS_APP_STORE_URL)}
          style={{backgroundColor: '#1e2530',
            borderRadius: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,}}
        >
          <Text className="text-xs font-medium text-white">iOS</Text>
        </Pressable>
      </View>
      <Pressable onPress={dismiss} style={{padding: 4}}>
        <Text className="text-base text-muted-foreground">×</Text>
      </Pressable>
    </View>
  );
}

export default InstallBanner;
