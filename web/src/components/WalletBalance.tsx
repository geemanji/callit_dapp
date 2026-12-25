import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import "./stellar-wallet.css";

export function WalletBalance({
  label,
  value,
  busy,
  refresh,
  children,
}: {
  label: string;
  value: ReactNode;
  busy: boolean;
  refresh: (() => void) | undefined;
  children?: ReactNode;
}) {
  return (
    <div className="xlm-card">
      <div className="row">
        <span>{label}</span>
        {refresh && (
          <button
            type="button"
            className="xlm-refresh"
            aria-label="Refresh balance"
            title="Refresh balance"
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw size={17} aria-hidden />
          </button>
        )}
      </div>
      <strong className="xlm-value">{value}</strong>
      {children}
    </div>
  );
}
