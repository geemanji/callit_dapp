import { usePaymentReturn, useDeposit } from "@/hooks/usePayments";
import { useMe } from "@/hooks/usePlayer";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useWallet } from "@/hooks/useWallet";
import { Player, Status } from "@/player/ui";
import { useState } from "react";
import { ArrowUpRight, History, Landmark } from "lucide-react";
import { WalletBalance } from "@/components/WalletBalance";
import { StellarPanel } from "@/components/StellarWallet";
import { BankWithdrawal } from "@/components/BankWithdrawal";
import { NGN, decimal } from "@/utils/assets";
const baseDeposit = Number(decimal(NGN.minStake, NGN.decimals));
export const Route = createFileRoute("/wallet")({
  component: () => (
    <Player title="Wallet" supportsXlm>
      <Overview />
    </Player>
  ),
});
function Overview() {
  const { previewXlm, setupOwner } = useWallet();
  if (previewXlm)
    return (
      <article>
        <StellarPanel setupOwner={setupOwner} />
        <Link to="/transactions">View XLM activity</Link>
      </article>
    );
  return <BalancePanel />;
}
function BalancePanel() {
  const { asset, balance } = useWallet();
  const me = useMe();
  return (
    <article>
      <section className="stack xlm-panel" aria-label={asset.symbol + " wallet"}>
        <div className="row">
          <h2 className="xlm-title">
            <Landmark aria-hidden size={24} />
            {asset.id === "NGN" ? "Naira" : "Wallet"} <small>{asset.symbol}</small>
          </h2>
          <Link className="inline-flex items-center gap-2" to="/transactions">
            <History aria-hidden size={17} />
            Transactions
          </Link>
        </div>
        <PaymentReturn />
        <div className="xlm-layout">
          <WalletBalance
            label="Available balance"
            value={me.data ? balance(me.data.balanceCents) : "…"}
            busy={me.isFetching}
            refresh={() => void me.refetch()}
          />
          <div className="xlm-transfer">
            <WalletActions balanceCents={me.data?.balanceCents ?? 0} />
          </div>
        </div>
      </section>
    </article>
  );
}

function PaymentReturn() {
  const { reference, result } = usePaymentReturn();
  if (!reference) return null;
  if (result.isFetching) return <p role="status">Confirming your payment…</p>;
  if (result.data?.credited)
    return (
      <p role="status" className="accent">
        Payment confirmed. Your NGN wallet has been credited.
      </p>
    );
  return (
    <div className="stack">
      <p role="status">
        {result.error?.message ??
          "Payment is not confirmed yet. If you were charged, wait for confirmation before making another payment."}
      </p>
    </div>
  );
}

function WalletActions({ balanceCents }: { balanceCents: number }) {
  const { asset } = useWallet();
  const [mode, setMode] = useState<"deposit" | "withdraw">();
  const [amount, setAmount] = useState("");
  const { action, deposit } = useDeposit();
  if (asset.id !== "NGN")
    return <p>Deposits and withdrawals for {asset.symbol} are unavailable.</p>;
  return (
    <>
      <div className="chips">
        {(["deposit", "withdraw"] as const).map((value) => (
          <button
            key={value}
            disabled={action.isPending}
            aria-pressed={mode === value}
            onClick={() => {
              action.reset();
              setAmount("");
              setMode(value === mode ? undefined : value);
            }}
          >
            {value === "deposit" ? "Add funds" : "Withdraw"}
          </button>
        ))}
      </div>
      {mode === "withdraw" && <BankWithdrawal balanceCents={balanceCents} />}
      {mode === "deposit" && (
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            deposit(form);
          }}
        >
          <label>
            Amount in naira (₦{baseDeposit} – ₦1,000,000)
            <input
              name="amount"
              type="number"
              min={baseDeposit}
              max="1000000"
              step="0.01"
              required
              placeholder={baseDeposit.toFixed(2)}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={action.isPending}
            />
          </label>
          {mode === "deposit" && (
            <div className="chips">
              {[baseDeposit, 500, 1000, 5000, 10000].map((value) => (
                <button
                  type="button"
                  key={value}
                  disabled={action.isPending}
                  aria-pressed={amount === String(value)}
                  onClick={() => setAmount(String(value))}
                >
                  ₦{value.toLocaleString("en-NG")}
                </button>
              ))}
            </div>
          )}
          <button disabled={action.isPending}>
            <span className="inline-flex items-center gap-2">
              Continue to Paystack <ArrowUpRight size={17} />
            </span>
          </button>
        </form>
      )}
      <Status state={action} />
      {action.isSuccess && !mode && <p role="status">Wallet updated.</p>}
    </>
  );
}
