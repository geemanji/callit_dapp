import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./client";
import { useWallet } from "./assets";
import { Status, useRead } from "./ui";
export function Transactions({ limit, children }: { limit?: number; children?: React.ReactNode }) {
  const { money, balance, asset } = useWallet();
  const wallet = useRead<{
    balanceCents: number;
    transactions: {
      id: string;
      kind: string;
      amountCents: number;
      note: string | null;
      createdAt: string;
    }[];
  }>("wallet");
  return (
    <>
      <Status state={wallet} allowRetry={!limit} />
      {wallet.data && (
        <>
          <div>
            <p>Available balance</p>
            <h2 className="accent">{balance(wallet.data.balanceCents)}</h2>
          </div>
          {children}
          {asset.id === "NGN" && <PendingDeposits />}
          <h2>{limit ? "Recent transactions" : "Activity"}</h2>
          {!wallet.data.transactions.length && <p>No transactions yet.</p>}
          {wallet.data.transactions.slice(0, limit).map((t) => (
            <div key={t.id} className="row result">
              <div>
                {t.kind === "deposit" && t.note?.startsWith("Paystack ")
                  ? "Paystack deposit"
                  : t.note || t.kind}
                <p>{new Date(t.createdAt).toLocaleString()}</p>
              </div>
              <b>{money(t.amountCents)}</b>
            </div>
          ))}
        </>
      )}
    </>
  );
}

type Deposit = { reference: string; amount_kobo: number; created_at: string };

function PendingDeposits() {
  const { money } = useWallet();
  const client = useQueryClient();
  const previous = useRef<Deposit[]>([]);
  const payments = useQuery({
    queryKey: ["player", "NGN", "paystack"],
    queryFn: () => request<{ deposits: Deposit[] }>("paystack"),
    refetchInterval: (query) => (query.state.data?.deposits.length ? 10000 : false),
    retry: 2,
  });
  const deposits = payments.data?.deposits;
  useEffect(() => {
    if (!deposits) return;
    if (previous.current.some((old) => !deposits.some((row) => row.reference === old.reference))) {
      for (const path of ["wallet", "me"])
        void client.invalidateQueries({ queryKey: ["player", "NGN", path] });
    }
    previous.current = deposits;
  }, [client, deposits]);
  if (payments.error) return <Status state={payments} allowRetry={false} />;
  if (!deposits?.length) return null;
  return (
    <section>
      <h2>Pending deposits</h2>
      <p>Payments update automatically. If charged, wait for confirmation before paying again.</p>
      {deposits.map((deposit) => (
        <div key={deposit.reference} className="row result">
          <b>Paystack · {money(deposit.amount_kobo)}</b>
          <small>{new Date(deposit.created_at).toLocaleString()}</small>
        </div>
      ))}
    </section>
  );
}
