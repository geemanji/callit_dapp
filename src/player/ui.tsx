import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TOPICS, money, request } from "./client";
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
  return useQuery({
    queryKey: ["player", path],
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
export function Stake() {
  return (
    <label>
      Stake (₦100 – ₦100,000)
      <input
        name="amount"
        required
        type="number"
        min="100"
        max="100000"
        step="0.01"
        placeholder="100.00"
      />
    </label>
  );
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
          <Dashboard key={id} title={title}>
            {children}
          </Dashboard>
        ) : (
          <p>Checking your session…</p>
        )}
      </div>
    </div>
  );
}
function Dashboard({ title, children }: { title: string; children: ReactNode }) {
  const me = useRead<typeof Me._output>("me");
  return (
    <>
      <header>
        <Link to="/" className="brand">
          callit
        </Link>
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
