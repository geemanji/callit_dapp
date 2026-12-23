import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TOPICS } from "./client";
import { AssetProvider, useWallet } from "./assets";
export { StakeInput as Stake } from "./assets";
import type { Me } from "@/lib/api-schemas/game";
import "./player.css";

const pages = [
  ["/", "Home"],
  ["/calls", "Calls"],
  ["/multiplayer", "Multiplayer"],
  ["/wallet", "Wallet"],
  ["/leaderboard", "Leaderboard"],
  ["/account", "Account"],
] as const;
export function useRead<T>(path: string, interval = false as number | false) {
  const { asset, request } = useWallet();
  return useQuery({
    queryKey: ["player", asset.id, path],
    queryFn: () => request<T>(path),
    refetchInterval: interval,
    retry: false,
  });
}
export function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSuccess: () => client.invalidateQueries({ queryKey: ["player"] }),
  });
}
export function Status({
  state,
}: {
  state: { isPending: boolean; error: Error | null; refetch?: () => unknown };
}) {
  if (state.error)
    return (
      <p role="alert">
        {state.error.message}{" "}
        {state.refetch && <button onClick={() => state.refetch?.()}>Retry</button>}
      </p>
    );
  return state.isPending ? <p role="status">Please wait…</p> : null;
}
export function Topic() {
  return (
    <label>
      Topic
      <select name="topic">
        {TOPICS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Player({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [id, setId] = useState("");
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      const next = session?.user.id ?? "";
      if (next !== id) {
        client.removeQueries({ queryKey: ["player"] });
        setId(next);
      }
      if (!next) void navigate({ to: "/sign-in", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, client, id]);
  return (
    <div className="player">
      <div className="wrap">
        {id ? (
          <AssetProvider key={id} owner={id}>
            <Dashboard title={title}>{children}</Dashboard>
          </AssetProvider>
        ) : (
          <p>Checking your session…</p>
        )}
      </div>
    </div>
  );
}
function Dashboard({ title, children }: { title: string; children: ReactNode }) {
  const { money, selector } = useWallet();
  const me = useRead<typeof Me._output>("me");
  return (
    <>
      <header>
        <Link to="/" className="brand">
          callit
        </Link>
        {selector}
        <Link to="/wallet" className="balance">
          {me.data ? money(me.data.balanceCents) : "Wallet"}
        </Link>
      </header>
      <nav>
        {pages.map(([to, label]) => (
          <Link key={to} to={to} activeOptions={{ exact: true }}>
            {label}
          </Link>
        ))}
      </nav>
      <main>
        <h1>{title}</h1>
        <Status state={me} />
        {me.data && children}
      </main>
      <footer>
        <Link to="/terms">Terms and Conditions</Link>
        {me.data?.isStaff && <Link to="/admin">Staff tools</Link>}
      </footer>
    </>
  );
}
