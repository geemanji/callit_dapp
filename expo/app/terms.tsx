import { useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { TERMS_VERSION } from "@/lib/registration";

const sections = [
  [
    "Who can use CALLIT",
    "You must be at least 18 to create an account. If your location requires a higher minimum age, you must meet that age too. Only participate where the activity is legal for you. Never let a minor use your account.",
  ],
  [
    "Your account",
    "Use accurate information and an email you control. Keep your password private. If someone else has access to your account, change your password and secure your email immediately.",
  ],
  [
    "Calls, stakes and winnings",
    "Review the rules, stake, deadline and payout shown before confirming a call. You can lose your entire stake. Winnings depend on the settled result and the rules for that activity.",
  ],
  [
    "Deposits and withdrawals",
    "Use only payment methods you are authorised to use. Check the amount, currency and any fees before confirming a transaction. Keep your transaction reference. A pending payment may take time to settle.",
  ],
  [
    "Responsible play",
    "Set a spending limit before playing. Never borrow money to play or chase losses. Stop if playing interferes with your finances, work or relationships. Seek help from a local gambling support service if you find it difficult to stop.",
  ],
  [
    "Fair play and account restrictions",
    "Do not use bots, collude with other players, manipulate results or use stolen payment details. CALLIT may suspend access while investigating suspected fraud or underage use and close accounts for confirmed violations.",
  ],
  [
    "Privacy",
    "CALLIT uses your email for authentication and account messages. We record your age declaration, the terms version and the time of acceptance. Your display name and results may be visible to other players in sessions and on leaderboards.",
  ],
  [
    "Disputed results and payments",
    "If you dispute a result or payment, keep the date, amount, reference and any screenshots. Include those details when requesting a review from CALLIT. Never share your password or a verification code.",
  ],
] as const;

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
      </ScrollView>
    </View>
  );
}
