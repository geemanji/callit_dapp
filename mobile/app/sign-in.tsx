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
import { supabase } from "@/integrations/supabase/client";
import {
  createRecovery,
  recoveryPrompt,
  recoverySuccess,
} from "@/utils/password-recovery";
import { registerWithTerms } from "@/lib/registration";
import { stellar } from "@/utils/stellar-config";
import { useThemeColors } from "@/lib/theme";

type Mode = "signIn" | "create" | "email" | "code" | "password";
const actions = {
  signIn: "Sign in",
  create: "Create account",
  email: "Send reset code",
  code: "Verify code",
  password: "Update password",
};

/** What went wrong, in the player's words; the service's own message never reaches the screen. */
function problem(error: unknown, mode: Mode): string {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  if (text.includes("invalid login"))
    return "That email and password don't match.";
  if (text.includes("not confirmed"))
    return "Confirm your email first: open the link we sent you.";
  if (text.includes("already registered"))
    return "There's already an account with that email. Sign in instead.";
  if (text.includes("disabled"))
    return "Signing in with email is switched off right now.";
  if (text.includes("password"))
    return "Choose a password of at least 6 characters.";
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
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<ReturnType<typeof createRecovery>>();
  const resetting = mode !== "signIn" && mode !== "create";
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const disabled = busy || (mode === "create" && !accepted);
  const [notice, setNotice] = useState<{ text: string; good: boolean } | null>(
    null,
  );

  if (loading) return <LoadingScreen />;
  if (session) return <Redirect href="/" />;

  const switchMode = (next: Mode) => {
    setMode(next);
    setRecovery(undefined);
    setCode("");
    setPassword("");
    setConfirmation("");
    setAccepted(false);
    setNotice(null);
  };

  const submit = async () => {
    if (disabled) return;
    const address = email.trim();
    if (mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setNotice({ text: "Enter a valid email address.", good: false });
      return;
    }
    if (!resetting && (!address || !password)) {
      setNotice({ text: "Enter your email and password.", good: false });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "email") {
        const { error } = await supabase.auth.resetPasswordForEmail(address);
        if (error) throw error;
        setMode("code");
        setNotice({ text: recoveryPrompt, good: true });
      } else if (mode === "code") {
        const flow = createRecovery(
          process.env.EXPO_PUBLIC_SUPABASE_URL,
          process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        );
        await flow.verify(address, code);
        setRecovery(flow);
        setCode("");
        setMode("password");
      } else if (mode === "password") {
        if (!recovery) return;
        await recovery.update(password, confirmation);
        switchMode("signIn");
        setNotice({ text: recoverySuccess, good: true });
      } else if (mode === "signIn") await signIn(address, password);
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
      const text =
        mode === "email"
          ? "Couldn’t send a code. Wait a moment and try again."
          : mode === "code"
            ? "Check your code or request a new one."
            : mode === "password" && error instanceof Error
              ? error.message
              : problem(error, mode);
      setNotice({ text, good: false });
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
          {mode === "email"
            ? "Enter your email to reset your password."
            : mode === "code"
              ? "Enter the reset code sent to " + email.trim()
              : mode === "password"
                ? "Choose a new password of at least 6 characters."
                : mode === "signIn"
                  ? "Sign in to place your bets."
                  : "Create your account to start betting."}
        </Text>

        <View className="mt-group gap-item">
          {mode === "code" ? (
            <Input
              value={code}
              onChangeText={setCode}
              placeholder="Reset code"
              accessibilityLabel="Reset code"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              editable={!busy}
              className="min-h-[52px]"
            />
          ) : (
            mode !== "password" && (
              <Input
                editable={!busy}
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
            )
          )}
          {mode !== "email" && mode !== "code" && (
            <PasswordInput
              value={password}
              onChangeText={setPassword}
              placeholder={mode === "password" ? "New password" : "Password"}
              accessibilityLabel={
                mode === "password" ? "New password" : "Password"
              }
              textContentType={mode === "signIn" ? "password" : "newPassword"}
              autoComplete={
                mode === "signIn" ? "current-password" : "new-password"
              }
              name="password"
              onSubmitEditing={() => void submit()}
              returnKeyType="go"
              placeholderTextColor={colors.mutedForeground}
              className="min-h-[52px]"
            />
          )}
          {mode === "password" && (
            <PasswordInput
              value={confirmation}
              onChangeText={setConfirmation}
              placeholder="Confirm password"
              accessibilityLabel="Confirm password"
              textContentType="newPassword"
              autoComplete="new-password"
              name="confirmation"
              onSubmitEditing={() => void submit()}
              className="min-h-[52px]"
            />
          )}
          {mode === "create" && (
            <View>
              {stellar.testnet && (
                <Text className="text-sm">After sign-in, the native app sets up a Stellar testnet wallet on this device. Your password cannot recover it.</Text>
              )}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accepted, disabled: busy }}
                accessibilityLabel="I am at least 18 years old and agree to the Terms and Conditions"
                disabled={busy}
                onPress={() => setAccepted((value) => !value)}
                className="min-h-[44px] flex-row items-center gap-3"
              >
                <View className="h-6 w-6 items-center justify-center rounded-md border border-primary">
                  {accepted && (
                    <Text className="font-bold text-primary">✓</Text>
                  )}
                </View>
                <Text className="flex-1 text-sm">
                  I am at least 18 years old and agree to the Terms and
                  Conditions.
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
              {actions[mode]}
            </Text>
          )}
        </Pressable>
        {mode !== "create" && mode !== "email" && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => switchMode("email")}
            className="mt-stack min-h-[44px] items-center justify-center"
          >
            <Text className="text-primary">
              {resetting ? "Request a new code" : "Forgot password?"}
            </Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => switchMode(mode === "signIn" ? "create" : "signIn")}
          className="mt-stack min-h-[44px] items-center justify-center active:opacity-60"
        >
          <Text className="text-foreground">
            {resetting
              ? "Back to sign in"
              : mode === "signIn"
                ? "New here? Create an account"
                : "Have an account? Sign in"}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
