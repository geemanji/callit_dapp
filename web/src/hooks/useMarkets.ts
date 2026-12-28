import { useStellarSession } from "./useStellarWallet";
import { useWallet } from "@/hooks/useWallet";
import { useAction, useRead } from "./usePlayer";
import { submitXlmMarket } from "./useXlmMarket";
import type { Market } from "@/lib/api-schemas/game";

export function useMarkets(interval: number | false = 30000) {
  return useRead<{ isStaff: boolean; markets: (typeof Market._output)[] }>("markets", interval);
}
export function useMarketStake({ id, question, options }: typeof Market._output) {
  const smart = useStellarSession();
  const { request, cents, previewXlm } = useWallet();
  const action = useAction();
  function stake(optionIndex: number, form: FormData, onSuccess: () => void) {
    action.mutate(async () => {
      if (previewXlm) {
        const current = await smart?.forStake();
        try {
          await submitXlmMarket(
            id,
            form,
            optionIndex,
            current,
            question + " · " + options[optionIndex]!.label,
          );
        } finally {
          if (smart && current) await smart.refreshBalances(current).catch(() => undefined);
        }
      } else await request("markets/" + id + "/stake", { optionIndex, stakeCents: cents(form) });
      onSuccess();
    });
  }
  return { action, stake };
}
export function useStaffMarkets() {
  const data = useMarkets(false);
  const { request } = useWallet();
  const action = useAction();
  function create(form: HTMLFormElement) {
    const values = new FormData(form);
    const options = values
      .getAll("option")
      .map((o) => String(o).trim())
      .filter(Boolean);
    action.mutate(async () => {
      await request("markets", {
        topic: values.get("topic"),
        question: values.get("question"),
        options,
        closesAt: new Date(String(values.get("close"))).toISOString(),
      });
      form.reset();
    });
  }
  function settle(id: string, resultIndex: number | null) {
    action.mutate(async () => {
      await request("markets/" + id + "/settle", { resultIndex });
    });
  }
  return { data, action, create, settle };
}
