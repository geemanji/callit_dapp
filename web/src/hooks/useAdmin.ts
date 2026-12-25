import { authEmailUrl } from "@/lib/auth-email-url";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useCallback } from "react";
import { z } from "zod/v4";
import { supabase } from "@/integrations/supabase/client";
export function useAdmin() {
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

  return {
    email,
    setEmail,
    password,
    setPassword,
    signInError,
    confirmationSent,
    user,
    signingIn,
    logoutFailed,
    setLogoutFailed,
    signingOut,
    section,
    setSection,
    handleSignIn,
    isStaff,
    accessError,
    refetch,
    signOut,
    flags,
    flagsLoading,
    flagsError,
    toggleFlag,
  };
}
