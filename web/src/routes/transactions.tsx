import { createFileRoute, Link } from "@tanstack/react-router";
import { Player } from "@/player/ui";
import { Transactions } from "@/player/transactions";
export const Route = createFileRoute("/transactions")({
  component: () => (
    <Player title="Transactions">
      <Link to="/wallet">← Wallet</Link>
      <article>
        <Transactions />
      </article>
    </Player>
  ),
});
