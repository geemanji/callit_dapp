import { Bell, Eye, EyeOff } from "lucide-react";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TOPICS } from "./client";
import { AssetProvider, useWallet } from "./assets";
export { StakeInput as Stake } from "./assets";
import type { Me } from "@/lib/api-schemas/game";
import "./player.css";
import { LoadingPage, LogoLoader } from "./LoadingPage";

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
  allowRetry = true,
}: {
  allowRetry?: boolean;
  state: { isPending: boolean; error: Error | null; refetch?: () => unknown };
}) {
  if (state.error)
    return (
      <p role="alert">
        {state.error.message}{" "}
        {allowRetry && state.refetch && <button onClick={() => state.refetch?.()}>Retry</button>}
      </p>
    );
  return state.isPending ? <LogoLoader /> : null;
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
  if (!id) return <LoadingPage />;
  return (
    <div className="player">
      <div className="wrap">
        <AssetProvider key={id} owner={id} allowPreview={title === "Wallet"}>
          <Dashboard title={title}>{children}</Dashboard>
        </AssetProvider>
      </div>
    </div>
  );
}
export function useMe() {
  return useRead<typeof Me._output>("me");
}
function Dashboard({ title, children }: { title: string; children: ReactNode }) {
  const { balance, selector, hidden, toggleBalance, previewXlm } = useWallet();
  const VisibilityIcon = hidden ? EyeOff : Eye;
  const me = useMe();
  return (
    <>
      <SiteHeader title={title}>
        {selector}
        {!previewXlm && (
          <div className="balance">
            <Link to="/wallet" aria-label={hidden ? "Wallet, balance hidden" : undefined}>
              {me.data ? balance(me.data.balanceCents) : "Wallet"}
            </Link>
            <button
              type="button"
              className="balance-toggle"
              onClick={toggleBalance}
              aria-label={hidden ? "Show balance" : "Hide balance"}
            >
              <VisibilityIcon size={18} aria-hidden />
            </button>
          </div>
        )}
        <Link
          className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 hover:text-lime-300"
          to="/notifications"
        >
          <Bell size={20} aria-hidden />
          <span className="sr-only">Notifications</span>
        </Link>
      </SiteHeader>
      <main>
        <h1>{title}</h1>
        <Status state={me} />
        {me.data && children}
      </main>
      <SiteFooter staff={me.data?.isStaff ?? false} />
    </>
  );
}
