import { useMutation } from "@tanstack/react-query";
import { connectStakeWallet } from "@/integrations/stellar/wallet";
import { request, withInput } from "@/player/client";
import type { StakeTerms } from "../../../mobile/lib/stellar";
import { decimal, parseUnits, XLM } from "../../../mobile/lib/assets";

export async function submitXlmMarket(id: string, form: FormData, index?: number) {
  const amount = String(form.get("amount") ?? "").trim();
  const stake = index === undefined ? 0n : BigInt(parseUnits(amount, XLM));
  if (stake > BigInt(XLM.maxStake)) throw Error("Amount exceeds the XLM limit.");
  const terms = await request<StakeTerms>(withInput("markets/stellar", { id }));
  if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
  const wallet = await connectStakeWallet();
  if (index === undefined) return void (await wallet.submit("claim", "", terms));
  if (
    terms.decision !== 0xffffffff ||
    terms.closes <= Date.now() / 1000 ||
    index < 0 ||
    index >= terms.count
  )
    throw Error("Market closed or outcome unavailable.");
  // The contract debits the smart account's Callit credit before recording a stake.
  const shortfall = stake - (await wallet.balance());
  if (shortfall > 0n) {
    if ((await wallet.walletBalance()) < shortfall)
      throw Error("Insufficient XLM. Fund your smart account in Wallet.");
    await wallet.submit("deposit", decimal(String(shortfall), XLM.decimals));
  }
  try {
    await wallet.submit("place_stake", amount, terms, index);
  } catch (error) {
    if (shortfall <= 0n) throw error;
    throw Error(
      "Deposit confirmed. Check the stake status in Wallet before retrying. " +
        (error instanceof Error ? error.message : ""),
    );
  }
}

export function useXlmClaim() {
  const claim = useMutation({
    mutationFn: (form: FormData) => submitXlmMarket(String(form.get("market")).trim(), form),
  });
  return {
    submit: claim.mutate,
    isPending: claim.isPending,
    error: claim.error,
    isSuccess: claim.isSuccess,
  };
}
