import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/player/client";
import { useRead } from "./usePlayer";

export type Transaction = {
  id: string;
  kind: string;
  amountCents: number | string;
  note: string | null;
  createdAt: string;
};
type Deposit = { reference: string; amount_kobo: number; created_at: string };

export function useTransactions() {
  return useRead<{ transactions: Transaction[] }>("wallet");
}

export function usePendingDeposits(enabled: boolean) {
  const client = useQueryClient();
  const previous = useRef<Deposit[]>([]);
  const payments = useQuery({
    queryKey: ["player", "NGN", "paystack"],
    queryFn: () => request<{ deposits: Deposit[] }>("paystack"),
    enabled,
    refetchInterval: (query) => (query.state.data?.deposits.length ? 10000 : false),
    retry: 2,
  });
  const deposits = payments.data?.deposits;
  useEffect(() => {
    if (!enabled || !deposits) return;
    if (previous.current.some((old) => !deposits.some((row) => row.reference === old.reference))) {
      for (const path of ["wallet", "me"])
        void client.invalidateQueries({ queryKey: ["player", "NGN", path] });
    }
    previous.current = deposits;
  }, [client, deposits, enabled]);
  return payments;
}
