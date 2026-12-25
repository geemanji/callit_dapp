import { createFileRoute, Link } from "@tanstack/react-router";
import { useWallet } from "@/player/assets";
import { Player, Status, useAction, useMe } from "@/player/ui";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request as api } from "@/player/client";
import { ArrowUpRight, History, Landmark } from "lucide-react";
import { WalletBalance } from "@/components/WalletBalance";
import { XlmStake } from "@/components/XlmStake";
import { StellarPanel } from "@/components/StellarWallet";
import { BankWithdrawal } from "@/components/BankWithdrawal";
export const Route = createFileRoute("/wallet")({
  component: () => (
    <Player title="Wallet">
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
        <XlmStake />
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
            <WalletActions />
          </div>
        </div>
      </section>
    </article>
  );
}

function PaymentReturn() {
  const client = useQueryClient();
  const [reference] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("reference") || params.get("trxref");
  });
  useEffect(() => {
    if (!reference) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("reference");
    url.searchParams.delete("trxref");
    window.history.replaceState(window.history.state, "", url);
  }, [reference]);
  const result = useQuery({
    queryKey: ["player", "paystack", reference],
    enabled: !!reference,
    queryFn: () => api<{ credited: boolean }>("paystack/verify", { reference }),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      query.state.data?.credited || query.state.dataUpdateCount + query.state.errorUpdateCount >= 6
        ? false
        : 10000,
  });
  useEffect(() => {
    if (result.data?.credited) {
      for (const path of ["me", "wallet", "paystack"])
        void client.invalidateQueries({ queryKey: ["player", "NGN", path] });
    }
  }, [client, result.data?.credited]);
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

function WalletActions() {
  const { request, cents, asset } = useWallet();
  const [mode, setMode] = useState<"deposit" | "withdraw">();
  const [amount, setAmount] = useState("");
  const action = useAction();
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
      {mode === "withdraw" && <BankWithdrawal />}
      {mode === "deposit" && (
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            action.mutate(async () => {
              const amountCents = cents(form);
              const { url } = await request<{ url: string }>("paystack", { amountCents });
              window.location.assign(url);
            });
          }}
        >
          <label>
            Amount in naira (₦500 – ₦1,000,000)
            <input
              name="amount"
              type="number"
              min="500"
              max="1000000"
              step="0.01"
              required
              placeholder="500.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={action.isPending}
            />
          </label>
          {mode === "deposit" && (
            <div className="chips">
              {[500, 1000, 5000, 10000].map((value) => (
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
