import { useStaffTransactions } from "@/hooks/useStaffTransactions";
import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { LogoLoader } from "./LoadingPage";

const filters = [
  ["ledger", "All activity"],
  ["deposit", "Deposits"],
  ["withdrawal", "Withdrawals"],
  ["pending", "Pending Paystack"],
] as const;
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const control =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-sm font-medium hover:bg-white/5 focus-visible:outline-[#eef20a] disabled:opacity-40";

export function StaffTransactions({ staffId }: { staffId: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const { filter, setFilter, page, setPage, query, verify, verifyPayment, data, busy } =
    useStaffTransactions(staffId);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#eef20a]">Transactions</h1>
          <p className="mt-1 text-sm text-slate-400">
            NGN wallets · {data?.domain ? `Paystack ${data.domain} mode` : "Newest first"}
          </p>
        </div>
        <button
          className={control}
          disabled={busy}
          onClick={() => {
            verify.reset();
            void query.refetch();
          }}
        >
          <RefreshCw size={15} className={query.isFetching ? "motion-safe:animate-spin" : ""} />{" "}
          Refresh
        </button>
      </div>
      <div role="group" aria-label="Transaction filters" className="flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <button
            key={value}
            disabled={verify.isPending}
            aria-pressed={filter === value}
            className={
              control +
              " aria-pressed:border-[#eef20a]/30 aria-pressed:bg-[#eef20a]/10 aria-pressed:text-[#eef20a]"
            }
            onClick={() => {
              verify.reset();
              setPage(0);
              setSelected(null);
              setFilter(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {filter === "withdrawal" && (
        <p className="text-sm text-slate-300">
          These entries record wallet debits. Bank payouts are not tracked here.
        </p>
      )}
      {verify.error && (
        <p role="alert" className="text-red-300">
          {verify.error.message}
        </p>
      )}
      {verify.data && (
        <p role="status" className="text-sm text-[#eef20a]">
          {verify.data.credited
            ? "Deposit confirmed and credited."
            : "Paystack has not confirmed this payment. No credit was issued."}
        </p>
      )}
      {query.isPending && <LogoLoader />}
      {query.error && (
        <p role="alert" className="text-red-300">
          {query.error.message} Use Refresh to retry.
        </p>
      )}
      {data && (
        <>
          <ul className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#10141b]">
            {!data.rows.length && (
              <li className="p-8 text-center text-sm text-slate-400">
                {filter === "pending" ? "No pending Paystack deposits." : "No transactions found."}
              </li>
            )}
            {data.rows.map((row) => {
              const expanded = selected === row.id;
              return (
                <li key={row.id}>
                  <div className="relative flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/5 sm:px-6">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? "transaction-details" : undefined}
                      onClick={() => setSelected(expanded ? null : row.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[#eef20a]"
                    >
                      <span className="block font-semibold wrap-anywhere">{row.player}</span>
                      <span className="mt-1 block text-sm capitalize text-slate-300">
                        {row.reference ? "Pending deposit" : row.kind.replaceAll("_", " ")}
                      </span>
                      <time className="text-xs text-slate-400" dateTime={row.createdAt}>
                        {new Date(row.createdAt).toLocaleString()}
                      </time>
                    </button>
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex items-center gap-2">
                        <b
                          className={
                            "tabular-nums " +
                            (row.reference
                              ? "text-amber-300"
                              : row.amountKobo > 0
                                ? "text-emerald-300"
                                : "text-white")
                          }
                        >
                          {ngn.format(row.amountKobo / 100)}
                        </b>
                        <ChevronDown
                          aria-hidden
                          size={18}
                          className={expanded ? "rotate-180 text-[#eef20a]" : "text-slate-400"}
                        />
                      </div>
                      {row.reference && (
                        <button
                          className={control + " relative z-10 text-[#eef20a]"}
                          disabled={busy}
                          aria-label={`Verify payment for ${row.player}, ${ngn.format(row.amountKobo / 100)} on ${new Date(row.createdAt).toLocaleString()}`}
                          onClick={() => {
                            if (row.reference) verifyPayment(row.reference);
                          }}
                        >
                          {verify.isPending && verify.variables === row.reference
                            ? "Verifying…"
                            : "Verify payment"}
                        </button>
                      )}
                    </div>
                  </div>
                  {expanded && (
                    <dl
                      id="transaction-details"
                      className="grid gap-4 border-t border-white/10 bg-black/20 p-4 text-sm wrap-anywhere sm:grid-cols-2 sm:px-6 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-slate-400"
                    >
                      <div>
                        <dt>Wallet status</dt>
                        <dd>
                          {row.reference
                            ? "Awaiting payment confirmation"
                            : row.amountKobo < 0
                              ? "Debited"
                              : row.amountKobo > 0
                                ? "Credited"
                                : "No balance change"}
                        </dd>
                      </div>
                      <div>
                        <dt>Recorded at (UTC)</dt>
                        <dd>{new Date(row.createdAt).toUTCString()}</dd>
                      </div>
                      <div>
                        <dt>{row.reference ? "Paystack reference" : "Transaction ID"}</dt>
                        <dd className="font-mono">{row.id}</dd>
                      </div>
                      <div>
                        <dt>Player ID</dt>
                        <dd className="font-mono">{row.playerId}</dd>
                      </div>
                      {row.note && (
                        <div className="sm:col-span-2">
                          <dt>Ledger note</dt>
                          <dd>{row.note}</dd>
                        </div>
                      )}
                      {row.kind === "withdrawal" && (
                        <div className="sm:col-span-2 text-slate-300">
                          <dt>Bank payout</dt>
                          <dd>The wallet debit alone does not confirm delivery to the bank.</dd>
                        </div>
                      )}
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
          {(page > 0 || data.hasMore) && (
            <div className="flex items-center justify-between text-sm">
              <button
                className={control}
                disabled={busy || page === 0}
                onClick={() => {
                  verify.reset();
                  setSelected(null);
                  setPage(page - 1);
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              Page {page + 1}
              <button
                className={control}
                disabled={busy || !data.hasMore}
                onClick={() => {
                  verify.reset();
                  setSelected(null);
                  setPage(page + 1);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
