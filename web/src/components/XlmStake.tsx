import { useState } from "react";
import { connectStakeWallet } from "@/integrations/stellar/wallet";
import { request, withInput } from "@/player/client";
import { stellar } from "../../../mobile/lib/stellar-config";
import type { StakeTerms } from "../../../mobile/lib/stellar";

export function XlmStake({ pick }: { pick?: { id: string; index: number; label: string } }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  return (
    <details>
      <summary>{pick ? "Stake XLM" : "Claim an XLM payout or refund"}</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const data = new FormData(e.currentTarget);
          const id = pick?.id ?? String(data.get("market")).trim();
          const amount = String(data.get("xlm") ?? "");
          setBusy(true);
          setNotice("");
          try {
            const wallet = await connectStakeWallet(data.get("source") === "smart");
            const terms = await request<StakeTerms>(withInput("markets/stellar", { id }));
            if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
            await wallet.submit(pick ? "place_stake" : "claim", amount, terms, pick?.index);
            setNotice(
              pick
                ? "Stake confirmed. Save the market ID to claim after settlement: " + id
                : "Claim confirmed. Check your Callit balance.",
            );
          } catch (error) {
            setNotice(error instanceof Error ? error.message : "Check your wallet and try again.");
          } finally {
            setBusy(false);
          }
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
