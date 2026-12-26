import { useState, useEffect } from "react";
import { useAction } from "./usePlayer";
import { useWallet } from "@/hooks/useWallet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request as api } from "@/player/client";
export function usePaymentReturn() {
  const client = useQueryClient();
  const [reference] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("reference") || params.get("trxref");
  });
  useEffect(() => {
    if (!reference) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("reference");
    url.searchParams.delete("trxref");
    window.history.replaceState(window.history.state, "", url);
  }, [reference]);
  const result = useQuery({
    queryKey: ["player", "paystack", reference],
    enabled: !!reference,
    queryFn: () => api<{ credited: boolean }>("paystack/verify", { reference }),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      query.state.data?.credited || query.state.dataUpdateCount + query.state.errorUpdateCount >= 6
        ? false
        : 10000,
  });
  useEffect(() => {
    if (result.data?.credited) {
      for (const path of ["me", "wallet", "paystack"])
        void client.invalidateQueries({ queryKey: ["player", "NGN", path] });
    }
  }, [client, result.data?.credited]);
  return { reference, result };
}
export function useDeposit() {
  const { request, cents } = useWallet();
  const action = useAction();
  function deposit(form: FormData | number) {
    action.mutate(async () => {
      const amountCents = typeof form === "number" ? form : cents(form);
      const { url } = await request<{ url: string }>("paystack", { amountCents });
      window.location.assign(url);
    });
  }
  return { action, deposit };
}
