import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { transactionPage, type transactionFilter } from "@/lib/api-schemas/staff-transactions";
import { request, withInput } from "./client";
import { LogoLoader } from "./LoadingPage";

const path = "staff/transactions";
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
  const client = useQueryClient();
  const [filter, setFilter] = useState<typeof transactionFilter._output>("ledger");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["staff-transactions", staffId, filter, page],
    queryFn: async () => transactionPage.parse(await request(withInput(path, { filter, page }))),
    retry: false,
    gcTime: 0,
  });
  const verify = useMutation({
    mutationFn: (reference: string) => request<{ credited: boolean }>(path, { reference }),
    onSuccess: async ({ credited }) => {
      if (!credited) return;
      if (page > 0 && query.data?.rows.length === 1) setPage(page - 1);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["staff-transactions", staffId] }),
        ...["me", "wallet", "paystack"].map((key) =>
          client.invalidateQueries({ queryKey: ["player", "NGN", key] }),
        ),
      ]);
    },
  });
  const data = query.data;
  const busy = query.isFetching || verify.isPending;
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
            {data.rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold wrap-anywhere">{row.player}</p>
                  <p className="mt-1 text-sm capitalize text-slate-300">
                    {row.reference ? "Pending deposit" : row.kind.replaceAll("_", " ")}
                  </p>
                  <time className="text-xs text-slate-400" dateTime={row.createdAt}>
                    {new Date(row.createdAt).toLocaleString()}
                  </time>
                </div>
                <div className="flex flex-col items-end gap-2">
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
                  {row.reference && (
                    <button
                      className={control + " text-[#eef20a]"}
                      disabled={busy}
                      aria-label={`Verify payment for ${row.player}, ${ngn.format(row.amountKobo / 100)} on ${new Date(row.createdAt).toLocaleString()}`}
                      onClick={() => {
                        if (row.reference) verify.mutate(row.reference);
                      }}
                    >
                      {verify.isPending && verify.variables === row.reference
                        ? "Verifying…"
                        : "Verify payment"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {(page > 0 || data.hasMore) && (
            <div className="flex items-center justify-between text-sm">
              <button
                className={control}
                disabled={busy || page === 0}
                onClick={() => {
                  verify.reset();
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
