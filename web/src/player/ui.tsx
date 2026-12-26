import { usePlayerId, useMe } from "@/hooks/usePlayer";
import { Bell, Eye, EyeOff } from "lucide-react";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { TOPICS } from "./client";
import { AssetProvider } from "./assets";
import { useWallet } from "@/hooks/useWallet";
export { StakeInput as Stake } from "./assets";
import "./player.css";
import { LoadingPage, LogoLoader } from "./LoadingPage";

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

export function Player({
  title,
  children,
  supportsXlm = false,
}: {
  title: string;
  children: ReactNode;
  supportsXlm?: boolean;
}) {
  const id = usePlayerId();
  if (!id) return <LoadingPage />;
  return (
    <div className="player">
      <div className="wrap">
        <AssetProvider key={id} owner={id} allowPreview={supportsXlm}>
          <Dashboard title={title}>{children}</Dashboard>
        </AssetProvider>
      </div>
    </div>
  );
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
