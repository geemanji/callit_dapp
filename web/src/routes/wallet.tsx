import { createFileRoute, Link } from "@tanstack/react-router";
import { useWallet } from "@/player/assets";
import { Player, Status, useAction } from "@/player/ui";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request as api } from "@/player/client";
import { ArrowUpRight } from "lucide-react";
import { Transactions } from "@/player/transactions";
export const Route = createFileRoute("/wallet")({
  component: () => (
    <Player title="Wallet">
      <Overview />
    </Player>
  ),
});
function Overview() {
  const { quickSelector, previewXlm } = useWallet();
  if (previewXlm)
    return (
      <article>
        {quickSelector}
        <h2>Stellar (XLM)</h2>
        <XlmTransfers />
      </article>
    );
  return (
    <article>
      {quickSelector}
      <PaymentReturn />
      <Transactions limit={5}>
        <WalletActions />
      </Transactions>
      <Link to="/transactions">All transactions →</Link>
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

function XlmTransfers() {
  return (
    <div className="stack">
      <p>XLM deposits and withdrawals are coming soon.</p>
      <div className="chips">
        <button className="secondary" disabled>
          Deposit XLM
        </button>
        <button className="secondary" disabled>
          Withdraw XLM
        </button>
      </div>
    </div>
  );
}

function WalletActions() {
  const { money, request, cents, asset } = useWallet();
  const [mode, setMode] = useState<"deposit" | "withdraw">();
  const [amount, setAmount] = useState("");
  const action = useAction();
  if (asset.symbol === "XLM") return <XlmTransfers />;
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
      {mode && (
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            action.mutate(async () => {
              const amountCents = cents(form);
              if (mode === "deposit") {
                const { url } = await request<{ url: string }>("paystack", { amountCents });
                window.location.assign(url);
                return;
              }
              if (!confirm("Withdraw " + money(amountCents) + " from your wallet?")) return;
              await request("wallet/" + mode, { amountCents });
              setMode(undefined);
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
            {mode === "deposit" ? (
              <span className="inline-flex items-center gap-2">
                Continue to Paystack <ArrowUpRight size={17} />
              </span>
            ) : (
              "Review withdrawal"
            )}
          </button>
        </form>
      )}
      <Status state={action} />
      {action.isSuccess && !mode && <p role="status">Wallet updated.</p>}
    </>
  );
}
