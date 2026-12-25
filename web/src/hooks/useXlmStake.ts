import { useState } from "react";
import { connectStakeWallet } from "@/integrations/stellar/wallet";
import { request, withInput } from "@/player/client";
import type { StakeTerms } from "../../../mobile/lib/stellar";
export function useXlmStake(pick?: { id: string; index: number }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit(data: FormData) {
    if (busy) return;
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
  }
  return { busy, notice, submit };
}
