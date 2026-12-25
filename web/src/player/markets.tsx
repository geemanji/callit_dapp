import { useRef, useState } from "react";
import {
  Atom,
  Bitcoin,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Coins,
  Cpu,
  Film,
  Globe,
  Landmark,
  Music,
  Trophy,
  Zap,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Market } from "@/lib/api-schemas/game";
import { Stake, Status, useAction, useRead } from "./ui";
import { useWallet } from "./assets";
import { XlmStake } from "@/components/XlmStake";
import "./markets.css";
type Event = typeof Market._output;
const pageSize = 6;

export function useMarkets() {
  return useRead<{ isStaff: boolean; markets: Event[] }>("markets", 30000);
}
export function Markets() {
  const events = useMarkets();
  const heading = useRef<HTMLHeadingElement>(null);
  const [selectedPage, setSelectedPage] = useState(1);
  const markets = events.data?.markets ?? [];
  const pages = Math.ceil(markets.length / pageSize);
  const page = Math.min(selectedPage, Math.max(1, pages));
  const start = (page - 1) * pageSize;

  function changePage(next: number) {
    setSelectedPage(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: "start" });
  }

  return (
    <>
      <div className="row">
        <h2 ref={heading} tabIndex={-1} className="scroll-mt-5">
          Live predictions
        </h2>
        {pages > 1 && (
          <small aria-live="polite" aria-atomic="true">
            {start + 1}–{Math.min(start + pageSize, markets.length)} of {markets.length} predictions
          </small>
        )}
        {events.data?.isStaff && <Link to="/admin">Manage</Link>}
      </div>
      <Status state={events} />
      {!events.data?.markets.length && events.data && (
        <article>
          <p>No markets available right now.</p>
        </article>
      )}
      <div className="grid-cards market-grid">
        {markets.slice(start, start + pageSize).map((m) => (
          <MarketCard key={m.id} market={m} />
        ))}
      </div>
      {pages > 1 && (
        <nav
          aria-label="Live predictions pagination"
          className="flex items-center justify-center gap-3 sm:gap-6"
        >
          <button
            type="button"
            className="secondary inline-flex items-center gap-1"
            disabled={page === 1}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeft size={18} aria-hidden />
            Previous
          </button>
          <span className="text-sm tabular-nums">
            Page {page} of {pages}
          </span>
          <button
            type="button"
            className="secondary inline-flex items-center gap-1"
            disabled={page === pages}
            onClick={() => changePage(page + 1)}
          >
            Next
            <ChevronRight size={18} aria-hidden />
          </button>
        </nav>
      )}
    </>
  );
}
const topicIcons: Record<string, typeof Trophy> = {
  football: Trophy,
  basketball: CircleDot,
  music: Music,
  movies: Film,
  "movies & tv": Film,
  science: Atom,
  history: Landmark,
  geography: Globe,
  tech: Cpu,
  crypto: Bitcoin,
};
const closingTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

function MarketCard({ market: m }: { market: Event }) {
  const { money, request, cents, asset } = useWallet();
  const [pick, choose] = useState<number>();
  const action = useAction();
  const open = m.status === "open" && Date.parse(m.closesAt) > Date.now();
  const status = m.status === "open" && !open ? "closed" : m.status;
  const Icon = topicIcons[m.topic.toLowerCase()] ?? Zap;
  const pool = BigInt(m.poolCents);
  return (
    <article className="market-card" aria-labelledby={`market-${m.id}`}>
      <div className="market-meta">
        <span className="market-topic">
          <Icon size={16} aria-hidden />
          {m.topic}
        </span>
        <span className="market-state" data-state={status}>
          {status === "void" ? "Voided" : status}
        </span>
      </div>
      <h3 id={`market-${m.id}`}>{m.question}</h3>
      <time dateTime={m.closesAt}>
        <CalendarClock size={15} aria-hidden />
        {open ? "Closes" : "Closed"} {closingTime.format(new Date(m.closesAt))}
      </time>
      <div className="market-outcomes">
        {m.options.map((o, i) => {
          const selected = open && pick === i;
          const winner = status === "settled" && m.resultIndex === i;
          const share =
            pool > 0n ? Number((BigInt(o.poolCents) * 1000n + pool / 2n) / pool) / 10 : 0;
          return (
            <button
              key={i}
              type="button"
              className="market-option"
              aria-pressed={selected || winner}
              disabled={!open || action.isPending}
              onClick={() => {
                action.reset();
                choose(selected ? undefined : i);
              }}
            >
              <span className="market-fill" aria-hidden style={{ width: share + "%" }} />
              <span className="market-choice">
                <span className="market-indicator" aria-hidden>
                  {(selected || winner) && <Check size={13} strokeWidth={3} />}
                </span>
                <span>
                  {o.label}
                  {winner && <small>Winner</small>}
                  {o.myStakeCents > 0 && <small>Your stake {money(o.myStakeCents)}</small>}
                </span>
              </span>
              <span className="market-amount">
                {money(o.poolCents)}
                {pool > 0n && <small>{share}% of pool</small>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="market-total">
        <span>
          <Coins size={16} aria-hidden />
          Total pool
        </span>
        <b>{money(m.poolCents)}</b>
      </div>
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
      {asset.id === "NGN" && open && pick !== undefined && (
        <XlmStake key={pick} pick={{ id: m.id, index: pick, label: m.options[pick]!.label }} />
      )}
      <Status state={action} />
      {action.isSuccess && <p role="status">Call recorded.</p>}
      {m.status === "settled" && <strong>Paid {money(m.myPayoutCents)}</strong>}
    </article>
  );
}
