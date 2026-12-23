import { LogoLoader } from "@/player/LoadingPage";
import { AuthCard, authField, authSubmit } from "@/components/AuthCard";
import { PasswordInput } from "@/player/PasswordInput";
import { SiteFooter } from "@/player/SiteChrome";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TERMS_VERSION } from "../../../mobile/lib/terms";
import "@/player/player.css";
export const Route = createFileRoute("/sign-in")({ component: SignIn });
function SignIn() {
  const navigate = useNavigate();
  const [accepted, setAccepted] = useState(false);
  const [create, setCreate] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => {
      if (s) void navigate({ to: "/", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  return (
    <div className="flex min-h-dvh flex-col bg-[#05070b]">
      <AuthCard title={create ? "Create account" : "Sign in"}>
        <form
          className="flex flex-col gap-4"
          key={String(create)}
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
              const result = create
                ? await supabase.auth.signUp({
                    ...credentials,
                    options: {
                      emailRedirectTo: location.origin + "/sign-in",
                      data: {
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
          <input
            className={authField}
            type="email"
            aria-label="Email"
            placeholder="Email"
            required
            name="email"
            autoComplete="email"
          />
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
                Use at least 6 characters.
              </p>
            )}
          </div>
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
            {busy ? <LogoLoader size={24} /> : create ? "Create account" : "Sign in"}
          </button>
        </form>
        <button
          className="mt-5 w-full border-t border-white/10 pt-4 text-sm font-medium text-slate-300 hover:text-[#eef20a] hover:underline"
          disabled={busy}
          onClick={() => {
            setCreate(!create);
            setAccepted(false);
            setNotice("");
          }}
        >
          {create ? "Already registered? Sign in" : "New here? Create an account"}
        </button>
      </AuthCard>
      <div className="player auth-footer">
        <SiteFooter />
      </div>
    </div>
  );
}
