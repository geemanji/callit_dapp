import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { StaffMarkets } from "@/player/staff-markets";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Admin — callit" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const queryClient = useQueryClient();

  // Check auth on mount
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ? { id: data.user.id } : null);
      setCheckingAuth(false);
    });
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setSignInError(error.message);
      return;
    }
    if (data.user) setUser({ id: data.user.id });
  };

  const { data: isStaff, isLoading: checkingStaff } = useQuery({
    queryKey: ["user-staff", user?.id],
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "staff")
        .maybeSingle();
      return Boolean(data);
    },
    enabled: Boolean(user),
  });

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
      .update({ enabled: !current, updated_by: user.id })
      .eq("name", flagName);
    await queryClient.invalidateQueries({ queryKey: ["feature-flags"] });
  };

  if (checkingAuth) {
    return (
      <main className="bg-[#05070b] flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Loading…</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="bg-[#05070b] flex min-h-screen items-center justify-center px-4">
        <div className="bg-[#10141b] w-full max-w-sm rounded-xl p-8">
          <h1 className="text-[#eef20a] text-xl font-bold mb-6">Staff sign in</h1>
          <form onSubmit={handleSignIn} className="flex flex-col gap-4">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-[#05070b] text-white rounded-lg px-4 py-2 border border-white/10 outline-none focus:border-[#eef20a]"
              required
            />
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-[#05070b] text-white rounded-lg px-4 py-2 pr-10 border border-white/10 outline-none focus:border-[#eef20a] w-full"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
            {signInError && <p className="text-red-400 text-sm">{signInError}</p>}
            <button
              type="submit"
              className="bg-[#eef20a] text-black font-bold py-2 rounded-lg hover:opacity-90 transition"
            >
              Sign in
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (checkingStaff) {
    return (
      <main className="bg-[#05070b] flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Checking access…</p>
      </main>
    );
  }

  if (!isStaff) {
    return (
      <main className="bg-[#05070b] flex min-h-screen items-center justify-center">
        <p className="text-white">Access denied — staff only.</p>
      </main>
    );
  }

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
