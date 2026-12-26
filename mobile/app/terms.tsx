import { Link, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { TERMS_VERSION, sections, supportEmail } from "@/utils/terms";

export default function TermsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View style={readable} className="items-start px-2">
        <Button
          variant="ghost"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/sign-in"))}
        >
          Back
        </Button>
      </View>
      <ScrollView
        contentContainerStyle={{
          ...readable,
          padding: 20,
          paddingBottom: insets.bottom + 32,
          gap: 20,
        }}
      >
        <View>
          <Text accessibilityRole="header" variant="title">
            Terms and Conditions
          </Text>
          <Text variant="caption">CALLIT · Version {TERMS_VERSION}</Text>
        </View>
        {sections.map(([title, body]) => (
          <View key={title} className="gap-2">
            <Text accessibilityRole="header" variant="subtitle">
              {title}
            </Text>
            <Text selectable className="leading-6">
              {body}
            </Text>
          </View>
        ))}
        <Link href={`mailto:${supportEmail}`} className="text-primary underline">
          Contact support · {supportEmail}
        </Link>
      </ScrollView>
    </View>
  );
}
