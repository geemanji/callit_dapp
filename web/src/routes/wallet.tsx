import { createFileRoute, Link } from "@tanstack/react-router";
import { useWallet } from "@/player/assets";
import { Player, Status, useRead, useAction } from "@/player/ui";
import { useState } from "react";
import { Transactions } from "@/player/transactions";
export const Route = createFileRoute("/wallet")({
  component: () => (
    <Player title="Wallet">
      <Overview />
    </Player>
  ),
});
function Overview() {
  const { money } = useWallet();
  const calls = useRead<{
    rounds: {
      id: string;
      topic: string;
      stakeCents: number;
      payoutCents: number;
      startedAt: string;
      status: string;
    }[];
  }>("rounds");
  return (
    <div className="grid-cards">
      <article>
        <Transactions limit={5} />
        <WalletActions />
        <Link to="/transactions">All transactions →</Link>
      </article>
      <article>
        <h2>My calls</h2>
        <Status state={calls} />
        {calls.data?.rounds.length === 0 && <p>No quiz calls yet.</p>}
        {calls.data?.rounds.map((r) => (
          <div className="row result" key={r.id}>
            <div>
              {r.topic} · {r.status}
              <p>{new Date(r.startedAt).toLocaleDateString()}</p>
            </div>
            <div>
              Stake {money(r.stakeCents)}
              <p>Paid {money(r.payoutCents)}</p>
            </div>
          </div>
        ))}
      </article>
    </div>
  );
}

function WalletActions() {
  const { money, request, cents, asset } = useWallet();
  const [mode, setMode] = useState<"deposit" | "withdraw">();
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
            const amountCents = cents(new FormData(e.currentTarget));
            if (
              !confirm(
                (mode === "deposit" ? "Add " : "Withdraw ") +
                  money(amountCents) +
                  (mode === "deposit" ? " to your wallet?" : " from your wallet?"),
              )
            )
              return;
            action.mutate(async () => {
              await request("wallet/" + mode, { amountCents });
              setMode(undefined);
            });
          }}
        >
          <label>
            Amount in naira (₦500 – ₦1,000,000)
            <input name="amount" type="number" min="500" max="1000000" step="0.01" required />
          </label>
          <button disabled={action.isPending}>
            Review {mode === "deposit" ? "deposit" : "withdrawal"}
          </button>
        </form>
      )}
      <Status state={action} />
      {action.isSuccess && <p role="status">Wallet updated.</p>}
    </>
  );
}
