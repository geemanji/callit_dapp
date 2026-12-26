import { createClient } from "@supabase/supabase-js";

export const recoveryPrompt =
  "If that email is registered, we sent a reset code. Check your inbox and spam folder.";
export const recoverySuccess =
  "Password updated. Sign in with your new password.";

// Verification creates a session. Keep it out of both apps' normal login listeners and storage.
export function createRecovery(
  url: string | undefined,
  key: string | undefined,
) {
  if (!url || !key) throw new Error("Missing Supabase configuration");
  const { auth } = createClient(url, key, {
    auth: {
      storageKey: "callit-recovery",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  let verified = false;
  return {
    async verify(email: string, code: string) {
      const { data, error } = await auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "recovery",
      });
      if (error || !data.session) throw new Error("Invalid code");
      verified = true;
    },
    async update(password: string, confirmation: string) {
      if (!verified) throw new Error("Verify your code first.");
      if (password.length < 6) throw new Error("Use at least 6 characters.");
      if (password !== confirmation) throw new Error("Passwords do not match.");
      const { error } = await auth.updateUser({ password });
      if (error)
        throw new Error("Try a different password or request a new code.");
      verified = false;
      await auth.signOut().catch(() => undefined);
    },
  };
}
