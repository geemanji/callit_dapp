import { authEmailUrl } from "@/lib/auth-email-url";
import { inviteCode, inviteLink } from "@/lib/invite-link";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TERMS_VERSION } from "@/utils/terms";
import { createRecovery, recoveryPrompt, recoverySuccess } from "@/utils/password-recovery";
import { useNavigate } from "@tanstack/react-router";
export function useSignIn() {
  const navigate = useNavigate();
  const [accepted, setAccepted] = useState(false);
  const [step, setStep] = useState<"email" | "code" | "password" | null>(null);
  const [address, setAddress] = useState("");
  const [recovery, setRecovery] = useState<ReturnType<typeof createRecovery>>();
  const [create, setCreate] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => {
      if (!s) return;
      const invite = inviteCode(window.location.search);
      if (invite) {
        void navigate({ to: "/multiplayer", search: { invite }, replace: true });
        return;
      }
      if (s.user.user_metadata?.["setup_stellar"] === "varial") {
        try {
          if (!localStorage.getItem("callit.varial.welcome." + s.user.id)) {
            sessionStorage.setItem("callit.varial.pending", s.user.id);
            void navigate({ to: "/wallet", replace: true });
            return;
          }
        } catch {
          // Sign-in must still work when browser storage is unavailable.
        }
      }
      void navigate({ to: "/", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  async function submit(data: FormData) {
    if (busy || (create && !data.has("terms"))) return;
    const credentials = {
      email: String(data.get("email")).trim(),
      password: String(data.get("password")),
    };
    setBusy(true);
    setNotice("");
    try {
      if (step === "email") {
        const { error } = await supabase.auth.resetPasswordForEmail(credentials.email, {
          redirectTo: authEmailUrl("sign-in"),
        });
        if (error) throw new Error("Couldn’t send a code. Wait a moment and try again.");
        setAddress(credentials.email);
        setStep("code");
        setNotice(recoveryPrompt);
        return;
      }
      if (step === "code") {
        const flow = createRecovery(
          import.meta.env["VITE_SUPABASE_URL"],
          import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
        );
        await flow.verify(address, String(data.get("code"))).catch(() => {
          throw new Error("Check your code or request a new one.");
        });
        setRecovery(flow);
        setStep("password");
        return;
      }
      if (step === "password" && recovery) {
        await recovery.update(credentials.password, String(data.get("confirmation")));
        setRecovery(undefined);
        setStep(null);
        setNotice(recoverySuccess);
        return;
      }
      const invite = inviteCode(window.location.search);
      const result = create
        ? await supabase.auth.signUp({
            ...credentials,
            options: {
              emailRedirectTo: invite
                ? inviteLink(authEmailUrl("sign-in"), invite)
                : authEmailUrl("sign-in"),
              data: {
                setup_stellar: "varial",
                age_18_plus_declared: true,
                terms_version: TERMS_VERSION,
                terms_accepted_at: new Date().toISOString(),
              },
            },
          })
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (create && !result.data.session) {
        setNotice("Check your email to confirm your account, then sign in.");
        setCreate(false);
        setAccepted(false);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return {
    accepted,
    setAccepted,
    step,
    setStep,
    address,
    setRecovery,
    create,
    setCreate,
    busy,
    notice,
    setNotice,
    submit,
  };
}
