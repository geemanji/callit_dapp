import { PasswordInput } from "@/player/PasswordInput";
import { AuthCard, authField, authSubmit } from "@/components/AuthCard";
import { LoadingPage } from "@/player/LoadingPage";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { z } from "zod/v4";
import { supabase } from "@/integrations/supabase/client";
import { StaffMarkets } from "@/player/staff-markets";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "callit Admin" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [signInError, setSignInError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [user, setUser] = useState<string | null>();
  const [signingIn, setSigningIn] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user.id ?? null);
      if (!session) {
        setLogoutFailed(false);
        setEmail("");
        setPassword("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setSignInError(null);
    setConfirmationSent(false);
    try {
      const credentials = { email: email.trim().toLowerCase(), password };
      const { error } = await supabase.auth.signInWithPassword(credentials);
      if (!error) return;
      if (error.code === "invalid_credentials") {
        const response = await fetch("/api/staff-signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(credentials),
          redirect: "error",
        });
        if (response.status !== 201) {
          if (response.status === 422)
            setSignInError("Choose a stronger password for your staff account.");
          else if (response.status === 409 || response.status === 400)
            setSignInError("Invalid email or password.");
          else setSignInError("Could not check staff registration. Please try again.");
          return;
        }
      } else if (error.code !== "email_not_confirmed") {
        setSignInError(error.message);
        return;
      }
      setPassword("");
      const confirmation = await supabase.auth.resend({
        type: "signup",
        email: credentials.email,
        options: { emailRedirectTo: window.location.origin + "/admin" },
      });
      if (confirmation.error) setSignInError(confirmation.error.message);
      else setConfirmationSent(true);
    } catch {
      setSignInError("Could not sign in. Please try again.");
    } finally {
      setSigningIn(false);
    }
  };

  const {
    data: isStaff,
    error: accessError,
    refetch,
  } = useQuery({
    queryKey: ["user-staff", user],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_me");
      if (error) throw error;
      const profile = z.object({ id: z.literal(user!), isStaff: z.boolean() }).parse(data);
      return profile.isStaff;
    },
    enabled: Boolean(user),
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (!user || isStaff !== false || logoutFailed) return;
    let active = true;
    async function clearPlayer() {
      try {
        const session = await supabase.auth.getSession();
        if (session.error) throw session.error;
        if (!active) return;
        if (session.data.session?.user.id !== user) {
          setUser(session.data.session?.user.id ?? null);
          return;
        }
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) throw error;
        queryClient.removeQueries({ queryKey: ["player"] });
        queryClient.removeQueries({ queryKey: ["feature-flags"] });
      } catch {
        if (active) setLogoutFailed(true);
      }
    }
    void clearPlayer();
    return () => {
      active = false;
    };
  }, [user, isStaff, logoutFailed, queryClient]);

  const {
    data: flags,
    isLoading: flagsLoading,
    error: flagsError,
  } = useQuery({
    queryKey: ["feature-flags"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("feature_flags")
        .select("id, name, enabled, description, updated_at, updated_by")
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: Boolean(user) && isStaff === true,
  });

  const toggleFlag = async (flagName: string, current: boolean) => {
    if (!user) return;
    await supabase
      .from("feature_flags")
      .update({ enabled: !current, updated_by: user })
      .eq("name", flagName);
    await queryClient.invalidateQueries({ queryKey: ["feature-flags"] });
  };

  if (user === undefined) return <LoadingPage />;

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AuthCard title="Staff sign in">
          <form onSubmit={handleSignIn} className="flex flex-col gap-4">
            <input
              type="email"
              placeholder="Email"
              aria-label="Email"
              autoComplete="email"
              disabled={signingIn}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={authField}
              required
            />
            <PasswordInput
              aria-label="Password"
              autoComplete="current-password"
              disabled={signingIn}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={authField}
              required
            />
            {confirmationSent && (
              <p role="status" className="text-sm text-slate-200">
                Check your email to confirm your account, then return here to sign in.
              </p>
            )}
            {signInError && (
              <p role="alert" className="text-red-400 text-sm">
                {signInError}
              </p>
            )}
            <button type="submit" disabled={signingIn} className={authSubmit}>
              {signingIn ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </AuthCard>
      </div>
    );
  }

  if (accessError || logoutFailed) {
    return (
      <main className="bg-[#05070b] flex min-h-screen items-center justify-center">
        <div className="text-center text-white">
          <p role="alert">
            {logoutFailed
              ? "Could not sign out of the current account."
              : "Could not check staff access."}
          </p>
          <button
            className="mt-4 text-[#eef20a]"
            onClick={() => (logoutFailed ? setLogoutFailed(false) : void refetch())}
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!isStaff) return <LoadingPage />;

  return (
    <main className="bg-[#05070b] min-h-screen px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <a href="/" className="text-white">
          ← Player home
        </a>
        <h1 className="text-[#eef20a] text-2xl font-bold my-8">Feature flags</h1>
        {flagsLoading && <p className="text-muted-foreground">Loading flags…</p>}
        {flagsError && <p className="text-red-400">Failed to load flags.</p>}
        {flags && (
          <div className="flex flex-col gap-4">
            {flags.map((flag) => (
              <div
                key={flag.id}
                className="bg-[#10141b] rounded-xl px-6 py-4 flex items-center gap-4"
              >
                <div className="flex-1">
                  <p className="text-white font-bold">{flag.name}</p>
                  {flag.description && (
                    <p className="text-muted-foreground text-sm">{flag.description}</p>
                  )}
                  <p className="text-muted-foreground text-xs mt-1">
                    Updated:{" "}
                    {flag.updated_at ? new Date(flag.updated_at).toLocaleDateString() : "—"}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={flag.enabled}
                  onChange={() => void toggleFlag(flag.name, flag.enabled)}
                  className="w-5 h-5 accent-[#eef20a] cursor-pointer"
                />
              </div>
            ))}
          </div>
        )}
        <StaffMarkets />
      </div>
    </main>
  );
}
