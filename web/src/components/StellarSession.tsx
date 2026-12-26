import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { StellarContext, useStellarWallet } from "@/hooks/useStellarWallet";

export function StellarSession({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState("");
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) =>
      setOwner(session?.user.id ?? ""),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <Session key={owner} owner={owner}>
      {children}
    </Session>
  );
}

function Session({ owner, children }: { owner: string; children: ReactNode }) {
  const state = useStellarWallet(owner);
  return <StellarContext.Provider value={state}>{children}</StellarContext.Provider>;
}
