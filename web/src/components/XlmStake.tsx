import { useXlmStake } from "@/hooks/useXlmStake";

import { stellar } from "../../../mobile/lib/stellar-config";

export function XlmStake({ pick }: { pick?: { id: string; index: number; label: string } }) {
  const { busy, notice, submit } = useXlmStake(pick);
  return (
    <details>
      <summary>{pick ? "Stake XLM" : "Claim an XLM payout or refund"}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await submit(new FormData(e.currentTarget));
        }}
      >
        <label>
          Stellar {stellar.name}
          <select name="source" disabled={busy}>
            <option value="smart">Smart account</option>
            <option value="base">Varial wallet</option>
          </select>
        </label>
        {pick ? (
          <label>
            Amount in XLM
            <input name="xlm" inputMode="decimal" required disabled={busy} />
          </label>
        ) : (
          <label>
            Market ID
            <input name="market" required disabled={busy} />
          </label>
        )}
        <button disabled={busy}>
          {busy ? "Checking…" : pick ? "Stake XLM on " + pick.label : "Claim XLM"}
        </button>
        {pick && (
          <small style={{ overflowWrap: "anywhere" }}>Market ID for claims: {pick.id}</small>
        )}
        {notice && (
          <p role="status" style={{ overflowWrap: "anywhere" }}>
            {notice}
          </p>
        )}
      </form>
    </details>
  );
}
