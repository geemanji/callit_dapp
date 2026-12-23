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
    [notice, setNotice] = useState(""),
    [show, setShow] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => {
      if (s) void navigate({ to: "/", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  return (
    <div className="player">
      <main className="auth">
        <img src="/logo.png" alt="Callit" width={96} height={96} />
        <article>
          <h1>{create ? "Create account" : "Sign in"}</h1>
          <form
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
                  setShow(false);
                }
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Email
              <input type="email" required name="email" autoComplete="email" />
            </label>
            <label>
              Password
              <input
                type={show ? "text" : "password"}
                required
                minLength={create ? 6 : 1}
                name="password"
                autoComplete={create ? "new-password" : "current-password"}
              />
            </label>
            <label>
              <input type="checkbox" checked={show} onChange={() => setShow(!show)} /> Show password
            </label>
            {create && (
              <label>
                <input
                  name="terms"
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  required
                />{" "}
                I am at least 18 years old and agree to the{" "}
                <Link target="_blank" to="/terms">
                  Terms and Conditions
                </Link>
                .
              </label>
            )}
            {notice && <p role="status">{notice}</p>}
            <button disabled={busy || (create && !accepted)}>
              {busy ? "Please wait…" : create ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              setCreate(!create);
              setAccepted(false);
              setShow(false);
              setNotice("");
            }}
          >
            {create ? "Already registered? Sign in" : "New here? Create an account"}
          </button>
        </article>
      </main>
    </div>
  );
}
