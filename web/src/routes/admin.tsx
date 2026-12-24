import { PasswordInput } from "@/player/PasswordInput";
import { AuthCard, authField, authSubmit } from "@/components/AuthCard";
import { LoadingPage } from "@/player/LoadingPage";
import { authEmailUrl } from "@/lib/auth-email-url";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useCallback } from "react";
import { z } from "zod/v4";
import { supabase } from "@/integrations/supabase/client";
import { StaffMarkets } from "@/player/staff-markets";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartNoAxesCombined,
  House,
  LogOut,
  SlidersHorizontal,
  ArrowLeftRight,
} from "lucide-react";
import { StaffTransactions } from "@/player/staff-transactions";

const tabStyle =
  "min-h-11 flex-1 gap-1 px-1 text-xs sm:gap-2 sm:px-3 sm:text-sm max-sm:[&>svg]:hidden text-slate-300 hover:text-white data-[state=active]:bg-[#eef20a] data-[state=active]:text-[#10141b] focus-visible:ring-[#eef20a]";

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
  const [signingOut, setSigningOut] = useState(false);
  const [section, setSection] = useState("flags");
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user.id ?? null);
      if (!session) {
        setSection("flags");
        setConfirmationSent(false);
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
        options: { emailRedirectTo: authEmailUrl("admin") },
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

  const signOut = useCallback(async () => {
    setSigningOut(true);
    setLogoutFailed(false);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      queryClient.removeQueries({ queryKey: ["player"] });
      queryClient.removeQueries({ queryKey: ["feature-flags"] });
    } catch {
      setLogoutFailed(true);
    } finally {
      setSigningOut(false);
    }
  }, [queryClient]);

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
        await signOut();
      } catch {
        if (active) setLogoutFailed(true);
      }
    }
    void clearPlayer();
    return () => {
      active = false;
    };
  }, [user, isStaff, logoutFailed, signOut]);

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

  if (accessError || (logoutFailed && !isStaff)) {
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
    <Tabs
      value={section}
      onValueChange={(next) => {
        setSection(next);
        window.scrollTo(0, 0);
      }}
      className="min-h-dvh bg-[#05070b] text-white"
    >
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0f16]/95 backdrop-blur-lg">
        <nav
          aria-label="Admin navigation"
          className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6"
        >
          <div className="flex items-center gap-2.5 font-semibold tracking-tight">
            <img src="/logo.png" alt="Callit" width={32} height={32} />
            Admin
          </div>
          <TabsList
            aria-label="Admin sections"
            className="order-last h-auto w-full gap-1 rounded-xl bg-[#1a202b] p-1 lg:order-none lg:w-auto"
          >
            <TabsTrigger value="flags" className={tabStyle}>
              <SlidersHorizontal size={16} aria-hidden />
              Flags
            </TabsTrigger>
            <TabsTrigger value="markets" className={tabStyle}>
              <ChartNoAxesCombined size={17} aria-hidden />
              Markets
            </TabsTrigger>
            <TabsTrigger value="transactions" className={tabStyle}>
              <ArrowLeftRight size={16} aria-hidden />
              Transactions
            </TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
            <a
              href="/"
              aria-label="Player home"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 hover:bg-white/5 hover:text-white focus-visible:outline-[#eef20a]"
            >
              <House size={17} aria-hidden />
              <span className="hidden sm:inline">Player home</span>
            </a>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void signOut()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 hover:border-red-400/40 hover:text-red-300 focus-visible:outline-[#eef20a] disabled:opacity-50"
            >
              <LogOut size={16} aria-hidden />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </nav>
        {logoutFailed && (
          <p role="alert" className="pb-3 text-center text-sm text-red-300">
            Could not sign out. Please try again.
          </p>
        )}
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <TabsContent value="flags" className="mt-0">
          <h1 className="text-[#eef20a] text-2xl font-bold mb-6">Feature flags</h1>
          {flags?.length === 0 && <p className="text-slate-400">No feature flags configured.</p>}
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
                    aria-label={flag.name}
                    checked={flag.enabled}
                    onChange={() => void toggleFlag(flag.name, flag.enabled)}
                    className="w-5 h-5 accent-[#eef20a] cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent
          value="markets"
          forceMount
          className="mt-0 data-[state=inactive]:hidden"
          hidden={section !== "markets"}
        >
          <StaffMarkets />
        </TabsContent>
        <TabsContent value="transactions" className="mt-0">
          <StaffTransactions key={user} staffId={user} />
        </TabsContent>
      </main>
    </Tabs>
  );
}
