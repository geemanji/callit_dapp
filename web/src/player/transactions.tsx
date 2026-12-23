import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
      <Status state={wallet} />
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
  const payments = useRead<{ deposits: Deposit[] }>("paystack");
  const [confirmed, setConfirmed] = useState("");
  if (payments.error) return <Status state={payments} />;
  return (
    <>
      {confirmed && (
        <p role="status" className="accent">
          Deposit verified. Your NGN balance has been updated.
        </p>
      )}
      {!!payments.data?.deposits.length && (
        <section>
          <h2>Pending deposits</h2>
          {payments.data.deposits.map((deposit) => (
            <PendingDeposit key={deposit.reference} deposit={deposit} onConfirmed={setConfirmed} />
          ))}
        </section>
      )}
    </>
  );
}

function PendingDeposit({
  deposit,
  onConfirmed,
}: {
  deposit: Deposit;
  onConfirmed: (reference: string) => void;
}) {
  const client = useQueryClient();
  const { money } = useWallet();
  const verify = useMutation({
    mutationFn: (reference: string) =>
      request<{ credited: boolean }>("paystack/verify", { reference }),
    onSuccess: async ({ credited }) => {
      if (credited) {
        onConfirmed(deposit.reference);
        await Promise.all(
          ["me", "wallet", "paystack"].map((path) =>
            client.invalidateQueries({ queryKey: ["player", "NGN", path] }),
          ),
        );
      }
    },
  });
  return (
    <div className="result">
      <div className="row">
        <b>Paystack · {money(deposit.amount_kobo)}</b>
        <a
          className="verify-payment"
          href={"/wallet?reference=" + encodeURIComponent(deposit.reference)}
          aria-disabled={verify.isPending}
          aria-label={`Refresh deposit of ${money(deposit.amount_kobo)} from ${new Date(deposit.created_at).toLocaleString()}`}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!verify.isPending) verify.mutate(deposit.reference);
          }}
        >
          {verify.isPending ? "Refreshing…" : "Refresh"}
        </a>
      </div>
      <p>{new Date(deposit.created_at).toLocaleString()}</p>
      {verify.error && <p role="alert">{verify.error.message}</p>}
      {verify.data?.credited === false && (
        <p role="status">Payment not confirmed yet. Check again before paying again.</p>
      )}
    </div>
  );
}
