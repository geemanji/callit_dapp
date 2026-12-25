import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, Trophy, RotateCcw, Flag } from "lucide-react";
import { Player, Status } from "@/player/ui";
import { useMarkets } from "@/hooks/useMarkets";
import { useWallet } from "@/hooks/useWallet";

export const Route = createFileRoute("/notifications")({
  component: () => (
    <Player title="Notifications">
      <Notifications />
    </Player>
  ),
});

function Notifications() {
  const events = useMarkets();
  const { balance, asset } = useWallet();
  const results = events.data?.markets
    .filter(
      (m) =>
        (m.status === "settled" || m.status === "void") &&
        m.options.some((o) => o.myStakeCents > 0),
    )
    .sort((a, b) => Date.parse(b.closesAt) - Date.parse(a.closesAt));
  return (
    <article>
      <div className="row">
        <h2>Call results · {asset.symbol}</h2>
        <Link to="/">Live predictions</Link>
      </div>
      <Status state={events} />
      {results?.length === 0 && (
        <div className="stack items-center py-8 text-center">
          <Bell className="accent" aria-hidden size={30} />
          <strong>No notifications yet</strong>
          <p>Results and refunds will appear here when your calls settle.</p>
        </div>
      )}
      {results?.map((m) => {
        const refund = m.status === "void";
        const win = m.myPayoutCents > 0;
        const Icon = refund ? RotateCcw : win ? Trophy : Flag;
        return (
          <div className="row result" key={m.id}>
            <div className="flex items-start gap-3">
              <Icon size={20} className="accent shrink-0" aria-hidden />
              <div>
                <strong>
                  {refund
                    ? "Stake refunded"
                    : win
                      ? "You won " + balance(m.myPayoutCents)
                      : "Call settled without a payout"}
                </strong>
                <p>{m.question}</p>
                <small>Market closed {new Date(m.closesAt).toLocaleString()}</small>
              </div>
            </div>
          </div>
        );
      })}
    </article>
  );
}
