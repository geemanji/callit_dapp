import { useWallet } from "./assets";
import { Status, useRead } from "./ui";
export function Transactions({ limit }: { limit?: number }) {
  const { money } = useWallet();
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
          <div className="row">
            <div>
              <p>Available balance</p>
              <h2 className="accent">{money(wallet.data.balanceCents)}</h2>
            </div>
            <button className="secondary" onClick={() => void wallet.refetch()}>
              Refresh
            </button>
          </div>
          <h2>{limit ? "Recent transactions" : "Activity"}</h2>
          {!wallet.data.transactions.length && <p>No transactions yet.</p>}
          {wallet.data.transactions.slice(0, limit).map((t) => (
            <div key={t.id} className="row result">
              <div>
                {t.note || t.kind}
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
