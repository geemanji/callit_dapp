import { LoadingScreen } from "@/components/LoadingScreen";
import { Image } from "expo-image";
import { Link, Redirect } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input, PasswordInput } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn, useSession } from "@/lib/supabase-auth";
import { registerWithTerms } from "@/lib/registration";
import { useThemeColors } from "@/lib/theme";

type Mode = "signIn" | "create";

/** What went wrong, in the player's words; the service's own message never reaches the screen. */
function problem(error: unknown, mode: Mode): string {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  if (text.includes("invalid login")) return "That email and password don't match.";
  if (text.includes("not confirmed")) return "Confirm your email first: open the link we sent you.";
  if (text.includes("already registered"))
    return "There's already an account with that email. Sign in instead.";
  if (text.includes("disabled")) return "Signing in with email is switched off right now.";
  if (text.includes("password")) return "Choose a password of at least 6 characters.";
  if (text.includes("email")) return "That email address doesn't look right.";
  return mode === "create"
    ? "The account couldn't be created. Try again."
    : "Sign-in didn't work. Try again.";
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { session, loading } = useSession();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const disabled = busy || (mode === "create" && !accepted);
  const [notice, setNotice] = useState<{ text: string; good: boolean } | null>(null);

  if (loading) return <LoadingScreen />;
  if (session) return <Redirect href="/" />;

  const submit = async () => {
    if (disabled) return;
    const address = email.trim();
    if (!address || !password) {
      setNotice({ text: "Enter your email and password.", good: false });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signIn") await signIn(address, password);
      else {
        await registerWithTerms(address, password, accepted);
        setAccepted(false);
        setNotice({
          text: "Almost there: open the link we emailed you, then sign in.",
          good: true,
        });
        setMode("signIn");
      }
    } catch (error) {
      setNotice({ text: problem(error, mode), good: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          ...readable,
          flexGrow: 1,
          justifyContent: "center",
          paddingHorizontal: 20,
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + 32,
        }}
      >
        <Image
          source={require("../assets/logo.png")}
          style={{ width: 88, height: 88, borderRadius: 22 }}
          contentFit="cover"
          accessibilityLabel="callit"
        />
        <Text
          accessibilityRole="header"
          className="mt-inset font-black text-foreground"
          style={{ fontSize: 52, lineHeight: 62, letterSpacing: -2 }}
        >
          callit
        </Text>
        <Text className="text-muted-foreground">
          {mode === "signIn"
            ? "Sign in to place your bets."
            : "Create your account to start betting."}
        </Text>

        <View className="mt-group gap-item">
          <Input
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            accessibilityLabel="Email"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus={Platform.OS === "web"}
            name="email"
            placeholderTextColor={colors.mutedForeground}
            className="min-h-[52px]"
          />
          <PasswordInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            accessibilityLabel="Password"
            textContentType={mode === "signIn" ? "password" : "newPassword"}
            autoComplete={mode === "signIn" ? "current-password" : "new-password"}
            name="password"
            onSubmitEditing={() => void submit()}
            returnKeyType="go"
            placeholderTextColor={colors.mutedForeground}
            className="min-h-[52px]"
          />
          {mode === "create" && (
            <View>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accepted, disabled: busy }}
                accessibilityLabel="I am at least 18 years old and agree to the Terms and Conditions"
                disabled={busy}
                onPress={() => setAccepted((value) => !value)}
                className="min-h-[44px] flex-row items-center gap-3"
              >
                <View className="h-6 w-6 items-center justify-center rounded-md border border-primary">
                  {accepted && <Text className="font-bold text-primary">✓</Text>}
                </View>
                <Text className="flex-1 text-sm">
                  I am at least 18 years old and agree to the Terms and Conditions.
                </Text>
              </Pressable>
              <Link
                href="/terms"
                push
                className="ml-9 py-3 text-sm font-semibold text-primary underline"
              >
                Read Terms and Conditions
              </Link>
            </View>
          )}
          <Text
            className={
              notice?.good
                ? "min-h-[20px] text-sm text-foreground"
                : "min-h-[20px] text-sm text-destructive"
            }
          >
            {notice?.text ?? ""}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy, disabled }}
          disabled={disabled}
          style={{ opacity: disabled && !busy ? 0.45 : 1 }}
          onPress={() => void submit()}
          className="mt-stack min-h-[52px] items-center justify-center rounded-control bg-primary active:bg-primary/85"
        >
          {busy ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text className="text-[17px] font-bold text-primary-foreground">
              {mode === "signIn" ? "Sign in" : "Create account"}
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => {
            setAccepted(false);
            setMode(mode === "signIn" ? "create" : "signIn");
            setNotice(null);
          }}
          className="mt-stack min-h-[44px] items-center justify-center active:opacity-60"
        >
          <Text className="text-foreground">
            {mode === "signIn" ? "New here? Create an account" : "Have an account? Sign in"}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
