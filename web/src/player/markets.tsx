import { useQuery } from "@tanstack/react-query";
import { poolQuote } from "@/utils/pool";
import { useMarkets, useMarketStake } from "@/hooks/useMarkets";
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
import { Stake, Status } from "./ui";
import { useWallet } from "@/hooks/useWallet";
import { useStellarSession } from "@/hooks/useStellarWallet";
import { formatAsset, XLM } from "@/utils/assets";
import { stellar } from "@/utils/stellar-config";
import "./markets.css";
type Event = typeof Market._output;
const pageSize = 6;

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
  const { money, previewXlm } = useWallet();
  const [pick, choose] = useState<number>();
  const { action, stake } = useMarketStake(m);
  const wallet = useStellarSession()?.wallet;
  const position = useQuery({
    queryKey: ["xlm-position", wallet?.address, m.id],
    enabled: previewXlm && !!wallet,
    queryFn: () => wallet!.position(m.id),
    refetchInterval: 30000,
    retry: false,
  });
  const backedPick = previewXlm ? position.data : null;
  const open = m.status === "open" && Date.parse(m.closesAt) > Date.now();
  const status = m.status === "open" && !open ? "closed" : m.status;
  const Icon = topicIcons[m.topic.toLowerCase()] ?? Zap;
  const xlm = useQuery({
    queryKey: ["xlm-pool", m.id, m.options.length],
    enabled: previewXlm,
    queryFn: async () => (await import("@/utils/stellar")).readXlmPool(m.id, m.options.length),
    refetchInterval: open ? 30000 : false,
    retry: false,
  });
  const pool = previewXlm ? (xlm.data?.total ?? 0n) : BigInt(m.poolCents);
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
          const backed = previewXlm ? (xlm.data?.amounts[i] ?? 0n) : BigInt(o.poolCents);
          const { share, multiplier } = poolQuote(pool, backed);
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
                  {backedPick?.outcome_index === i && (
                    <small>Your stake {formatAsset(String(backedPick.amount), XLM)}</small>
                  )}
                  {!previewXlm && o.myStakeCents > 0 && (
                    <small>Your stake {money(o.myStakeCents)}</small>
                  )}
                </span>
              </span>
              {(!previewXlm || pool > 0n) && (
                <span className="market-amount">
                  {open && multiplier && <strong>{multiplier}</strong>}
                  {!previewXlm && <small>{money(o.poolCents)}</small>}
                  {pool > 0n && <small>{share}% of pool</small>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!previewXlm && (
        <div className="market-total">
          <span>
            <Coins size={16} aria-hidden />
            Total pool
          </span>
          <b>{money(m.poolCents)}</b>
        </div>
      )}
      {previewXlm && xlm.isError && <small>XLM pool unavailable</small>}
      {open && pick !== undefined && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            stake(pick, new FormData(e.currentTarget), () => {
              choose(undefined);
              if (previewXlm) {
                void xlm.refetch();
                if (wallet) void position.refetch();
              }
            });
          }}
        >
          {!backedPick && <Stake />}
          {previewXlm && !backedPick && (
            <small>
              Smart account · Stellar {stellar.name}. If your Callit balance is low, approve a
              deposit for the difference before approving the stake.
            </small>
          )}
          {!backedPick && (
            <button disabled={action.isPending}>Back {m.options[pick]?.label}</button>
          )}
          {previewXlm && position.data !== null && (
            <button
              type="button"
              className="secondary"
              disabled={action.isPending || backedPick?.outcome_index === pick}
              onClick={() => {
                const form = new FormData();
                form.set("intent", "change");
                stake(pick, form, () => {
                  choose(undefined);
                  void xlm.refetch();
                  if (wallet) void position.refetch();
                });
              }}
            >
              Sign change to {m.options[pick]?.label} · keep existing stake
            </button>
          )}
        </form>
      )}
      <Status state={action} />
      {action.isSuccess && (
        <p role="status">{previewXlm ? "XLM stake confirmed." : "Call recorded."}</p>
      )}

      {!previewXlm && m.status === "settled" && <strong>Paid {money(m.myPayoutCents)}</strong>}
    </article>
  );
}
