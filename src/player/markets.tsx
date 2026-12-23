import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Market } from "@/lib/api-schemas/game";
import { Stake, Status, useAction, useRead } from "./ui";
import { useWallet } from "./assets";
type Event = typeof Market._output;
export function Markets() {
  const events = useRead<{ isStaff: boolean; markets: Event[] }>("markets", 30000);
  return (
    <>
      <div className="row">
        <h2>Live predictions</h2>
        {events.data?.isStaff && <Link to="/admin">Manage</Link>}
      </div>
      <Status state={events} />
      {!events.data?.markets.length && events.data && (
        <article>
          <p>No markets available right now.</p>
        </article>
      )}
      <div className="grid-cards">
        {events.data?.markets.map((m) => (
          <MarketCard key={m.id} market={m} />
        ))}
      </div>
    </>
  );
}
function MarketCard({ market: m }: { market: Event }) {
  const { money, request, cents } = useWallet();
  const [pick, choose] = useState<number>();
  const action = useAction();
  const open = m.status === "open" && Date.parse(m.closesAt) > Date.now();
  return (
    <article>
      <div className="row">
        <strong>{m.topic}</strong>
        <small>
          {m.status} · {new Date(m.closesAt).toLocaleString()}
        </small>
      </div>
      <h2>{m.question}</h2>
      <p>Pool {money(m.poolCents)}</p>
      {m.options.map((o, i) => (
        <button
          key={i}
          aria-pressed={pick === i || m.resultIndex === i}
          disabled={!open || action.isPending}
          onClick={() => choose(i)}
        >
          {m.resultIndex === i ? "✓ " : ""}
          {o.label} · {money(o.poolCents)}
          {o.myStakeCents > 0 ? " · Yours " + money(o.myStakeCents) : ""}
        </button>
      ))}
      {open && pick !== undefined && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const stakeCents = cents(new FormData(e.currentTarget));
            action.mutate(async () => {
              await request("markets/" + m.id + "/stake", { optionIndex: pick, stakeCents });
              choose(undefined);
            });
          }}
        >
          <Stake />
          <button disabled={action.isPending}>Back {m.options[pick]?.label}</button>
        </form>
      )}
      <Status state={action} />
      {action.isSuccess && <p>Call recorded.</p>}
      {m.status === "settled" && <strong>Paid {money(m.myPayoutCents)}</strong>}
    </article>
  );
}
