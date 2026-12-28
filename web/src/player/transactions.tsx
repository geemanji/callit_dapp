import { useStellarSession } from "@/hooks/useStellarWallet";
import { useQuery } from "@tanstack/react-query";
import { XLM, formatAsset } from "@/utils/assets";
import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Clock3, History, ReceiptText, Wallet } from "lucide-react";
import { usePendingDeposits, useTransactions, type Transaction } from "@/hooks/useTransactions";
import { useWallet } from "@/hooks/useWallet";
import { Status } from "./ui";
import "./transactions.css";

const timestamp = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function ActivityRow({
  title,
  date,
  amount,
  pending = false,
}: {
  title: string;
  date: string;
  amount: Transaction["amountCents"];
  pending?: boolean;
}) {
  const { money, previewXlm } = useWallet();
  const direction = pending
    ? "pending"
    : Number(amount) < 0
      ? "out"
      : Number(amount) > 0
        ? "in"
        : "neutral";
  const Icon = { pending: Clock3, in: ArrowDownLeft, out: ArrowUpRight, neutral: ReceiptText }[
    direction
  ];
  return (
    <li className="activity-row" data-direction={direction}>
      <span className="activity-icon">
        <Icon size={20} aria-hidden />
      </span>
      <div>
        <strong>{title}</strong>
        <time dateTime={date}>{timestamp.format(new Date(date))}</time>
      </div>
      <b>
        {direction === "in" && "+"}
        {previewXlm ? formatAsset(amount, XLM) : money(amount)}
      </b>
    </li>
  );
}

function transactionTitle(t: Transaction) {
  if (t.kind === "deposit" && t.note?.startsWith("Paystack ")) return "Paystack deposit";
  return t.note || t.kind.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}

export function Transactions() {
  return useWallet().previewXlm ? <XlmActivity /> : <AccountActivity />;
}
function XlmActivity() {
  const session = useStellarSession();
  const wallet = session?.wallet;
  const history = useQuery({
    queryKey: ["xlm-history", wallet?.address],
    enabled: !!wallet,
    queryFn: () => wallet!.history(),
    refetchInterval: 10000,
  });
  return (
    <article className="activity-panel">
      <div className="row">
        <h2>XLM activity</h2>
        <Link to="/wallet">Wallet</Link>
      </div>
      {!wallet ? (
        <p>Connect your smart account in Wallet to see its activity.</p>
      ) : (
        <>
          <p>Latest 50 confirmations on this device.</p>
          {session?.pending && (
            <p role="status">Transaction pending. Check confirmation in Wallet.</p>
          )}
          <Status state={history} />
          {history.data && <HistoryList rows={history.data} symbol="XLM" />}
        </>
      )}
    </article>
  );
}
function AccountActivity() {
  const { asset } = useWallet();
  const wallet = useTransactions();
  const naira = asset.id === "NGN";
  const payments = usePendingDeposits(naira);
  const deposits = naira ? payments.data?.deposits : undefined;
  const rows = wallet.data?.transactions;
  const empty =
    rows?.length === 0 && !wallet.error && (!naira || (payments.isSuccess && !deposits?.length));
  return (
    <article className="activity-panel">
      <div className="row">
        <div className="flex items-center gap-2">
          <History aria-hidden size={20} className="accent" />
          <h2>Activity</h2>
          <span className="activity-asset">{asset.symbol}</span>
        </div>
        <Link to="/wallet" className="inline-flex items-center gap-2 text-sm font-semibold">
          <Wallet size={17} aria-hidden /> Wallet
        </Link>
      </div>
      <Status state={wallet} />
      {naira && (payments.error || (payments.isPending && rows?.length === 0)) && (
        <Status state={payments} allowRetry={false} />
      )}
      {!!deposits?.length && (
        <section className="activity-pending">
          <h3>Pending deposits</h3>
          <p>
            Payments update automatically. If charged, wait for confirmation before paying again.
          </p>
          <ul>
            {deposits.map((d) => (
              <ActivityRow
                key={d.reference}
                title="Paystack"
                date={d.created_at}
                amount={d.amount_kobo}
                pending
              />
            ))}
          </ul>
        </section>
      )}
      {rows && (rows.length > 0 || empty) && <HistoryList rows={rows} symbol={asset.symbol} />}
    </article>
  );
}
function HistoryList({ rows, symbol }: { rows: Transaction[]; symbol: string }) {
  return (
    <>
      {!rows.length && (
        <div className="activity-empty">
          <span className="activity-icon">
            <ReceiptText size={32} aria-hidden />
          </span>
          <h3>No transactions yet.</h3>
          <p>Your {symbol} deposits, withdrawals and predictions will appear here.</p>
        </div>
      )}
      {!!rows?.length && (
        <ul aria-label="Transaction history">
          {rows.map((t) => (
            <ActivityRow
              key={t.id}
              title={transactionTitle(t)}
              date={t.createdAt}
              amount={t.amountCents}
            />
          ))}
        </ul>
      )}
    </>
  );
}
