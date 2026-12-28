import { connectStakeWallet } from "@/integrations/stellar/wallet";
import { request, withInput } from "@/player/client";
import type { StakeTerms } from "@/utils/stellar";
import { decimal, parseUnits, XLM } from "@/utils/assets";

export async function submitXlmMarket(
  id: string,
  form: FormData,
  index: number,
  connected?: Awaited<ReturnType<typeof connectStakeWallet>>,
  activityLabel?: string,
) {
  const amount = String(form.get("amount") ?? "").trim();
  const changing = form.get("intent") === "change";
  const stake = changing ? 0n : BigInt(parseUnits(amount, XLM));
  if (stake > BigInt(XLM.maxStake)) throw Error("Amount exceeds the XLM limit.");
  const terms = {
    ...(await request<StakeTerms>(withInput("markets/stellar", { id }))),
    ...(activityLabel && { activityLabel }),
  };
  if (terms.id !== id.toLowerCase()) throw Error("Unexpected market.");
  const wallet = connected ?? (await connectStakeWallet());
  if (
    terms.decision !== 0xffffffff ||
    terms.closes <= Date.now() / 1000 ||
    index < 0 ||
    index >= terms.count
  )
    throw Error("Market closed or outcome unavailable.");
  if (changing) {
    await wallet.submit("change_pick", "", terms, index);
    return;
  }
  if (await wallet.position(id))
    throw Error("You already have a stake here. Select a different outcome and sign the change.");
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
