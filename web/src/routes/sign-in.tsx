import { useSignIn } from "@/hooks/useSignIn";
import { inviteCode } from "@/lib/invite-link";
import { LogoLoader } from "@/player/LoadingPage";

import { AuthCard, authField, authSubmit } from "@/components/AuthCard";
import { PasswordInput } from "@/player/PasswordInput";
import { SiteFooter } from "@/player/SiteChrome";
import { createFileRoute, Link } from "@tanstack/react-router";

import "@/player/player.css";
export const Route = createFileRoute("/sign-in")({ component: SignIn });
function SignIn() {
  const {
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
  } = useSignIn();
  const invite = typeof window !== "undefined" && inviteCode(window.location.search);
  return (
    <div className="flex h-dvh flex-col bg-[#05070b] [&>main]:overflow-y-auto [&>main]:items-start [&>main>div]:my-auto">
      <AuthCard title={step ? "Reset password" : create ? "Create account" : "Sign in"}>
        {invite && (
          <p>Multiplayer invite {invite}. Sign in or create an account to preview the lobby.</p>
        )}
        <form
          className="flex flex-col gap-4"
          key={step ?? String(create)}
          onSubmit={async (e) => {
            e.preventDefault();
            await submit(new FormData(e.currentTarget));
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
