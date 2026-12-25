import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/player/client";
import { useAction } from "./usePlayer";
import { withdrawalAmount } from "../../../mobile/lib/withdrawal";

type Transfer = { reference: string; amountCents: number; status: string };
type Options = { banks: { name: string; code: string }[]; domain: string; latest: Transfer | null };
const path = "wallet/withdraw";
export function useWithdrawal() {
  const client = useQueryClient();
  const action = useAction();
  const [review, setReview] = useState<{ name: string; reference: string; amountCents: number }>();
  const options = useQuery({
    queryKey: ["player", "withdrawal-options"],
    queryFn: () => request<Options>(path),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const latest = options.data?.latest;
  const disabled = action.isPending || options.isFetching;
  async function refresh() {
    await options.refetch();
    await client.invalidateQueries({ queryKey: ["player", "NGN"] });
  }
  function submit(element: HTMLFormElement) {
    const form = new FormData(element);
    action.mutate(async () => {
      if (review) {
        try {
          await request(path, {
            reference: review.reference,
            amountCents: review.amountCents,
          });
          setReview(undefined);
          element.reset();
        } finally {
          await options.refetch();
        }
        return;
      }
      const amountCents = withdrawalAmount(String(form.get("amount")));
      const result = await request<{ accountName: string; reference: string }>(path, {
        amountCents,
        bankCode: form.get("bank"),
        accountNumber: form.get("account"),
      });
      setReview({
        name: result.accountName,
        amountCents,
        reference: result.reference,
      });
    });
  }
  return { action, options, latest, disabled, review, setReview, refresh, submit };
}
