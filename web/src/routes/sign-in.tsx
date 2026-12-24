import { LogoLoader } from "@/player/LoadingPage";
import { authEmailUrl } from "@/lib/auth-email-url";
import { AuthCard, authField, authSubmit } from "@/components/AuthCard";
import { PasswordInput } from "@/player/PasswordInput";
import { SiteFooter } from "@/player/SiteChrome";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TERMS_VERSION } from "../../../mobile/lib/terms";
import {
  createRecovery,
  recoveryPrompt,
  recoverySuccess,
} from "../../../mobile/lib/password-recovery";
import "@/player/player.css";
export const Route = createFileRoute("/sign-in")({ component: SignIn });
function SignIn() {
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
  return (
    <div className="flex min-h-dvh flex-col bg-[#05070b]">
      <AuthCard title={step ? "Reset password" : create ? "Create account" : "Sign in"}>
        <form
          className="flex flex-col gap-4"
          key={step ?? String(create)}
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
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
              const result = create
                ? await supabase.auth.signUp({
                    ...credentials,
                    options: {
                      emailRedirectTo: authEmailUrl("sign-in"),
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
          }}
        >
          {step === "code" ? (
            <input
              className={authField}
              name="code"
              aria-label="Reset code"
              placeholder="Reset code"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
            />
          ) : step === "password" ? (
            <>
              <PasswordInput
                className={authField}
                name="password"
                aria-label="New password"
                placeholder="New password"
                autoComplete="new-password"
                required
                minLength={6}
              />
              <PasswordInput
                className={authField}
                name="confirmation"
                aria-label="Confirm password"
                placeholder="Confirm password"
                autoComplete="new-password"
                required
                minLength={6}
              />
              <p className="text-xs text-slate-400">Use at least 6 characters.</p>
            </>
          ) : (
            <input
              className={authField}
              type="email"
              aria-label="Email"
              placeholder="Email"
              required
              name="email"
              defaultValue={address}
              autoComplete="email"
            />
          )}
          {!step && (
            <div>
              <PasswordInput
                className={authField}
                aria-label="Password"
                placeholder="Password"
                aria-describedby={create ? "password-guidance" : undefined}
                id="password"
                required
                minLength={create ? 6 : 1}
                name="password"
                autoComplete={create ? "new-password" : "current-password"}
              />
              {create && (
                <p id="password-guidance" className="mt-2 text-xs text-slate-400">
                  Use at least 6 characters. After sign-in, you can finish Stellar smart account
                  setup with Varial.
                </p>
              )}
            </div>
          )}
          {create && (
            <label className="flex items-start gap-3 text-sm leading-5 text-slate-300">
              <input
                className="mt-0.5 size-4 shrink-0 accent-[#eef20a]"
                name="terms"
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                required
              />
              <span>
                I am at least 18 years old and agree to the{" "}
                <Link
                  className="text-[#eef20a] underline underline-offset-2"
                  target="_blank"
                  to="/terms"
                >
                  Terms and Conditions
                </Link>
                .
              </span>
            </label>
          )}
          {notice && (
            <p className="rounded-lg bg-white/5 p-3 text-sm text-slate-200" role="status">
              {notice}
            </p>
          )}
          <button className={authSubmit} disabled={busy || (create && !accepted)}>
            {busy ? (
              <LogoLoader size={24} />
            ) : step === "email" ? (
              "Send reset code"
            ) : step === "code" ? (
              "Verify code"
            ) : step === "password" ? (
              "Update password"
            ) : create ? (
              "Create account"
            ) : (
              "Sign in"
            )}
          </button>
        </form>
        {!create && step !== "email" && (
          <button
            className="mt-4 w-full text-sm text-[#eef20a]"
            disabled={busy}
            onClick={() => {
              setRecovery(undefined);
              setNotice("");
              setStep("email");
            }}
          >
            {step ? "Request a new code" : "Forgot password?"}
          </button>
        )}
        <button
          className="mt-5 w-full border-t border-white/10 pt-4 text-sm font-medium text-slate-300 hover:text-[#eef20a] hover:underline"
          disabled={busy}
          onClick={() => {
            if (step) {
              setStep(null);
              setRecovery(undefined);
            } else setCreate(!create);
            setAccepted(false);
            setNotice("");
          }}
        >
          {step
            ? "Back to sign in"
            : create
              ? "Already registered? Sign in"
              : "New here? Create an account"}
        </button>
      </AuthCard>
      <div className="player auth-footer">
        <SiteFooter />
      </div>
    </div>
  );
}
