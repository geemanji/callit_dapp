import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { transactionPage, type transactionFilter } from "@/lib/api-schemas/staff-transactions";
import { request, withInput } from "@/player/client";
const path = "staff/transactions";
export function useStaffTransactions(staffId: string) {
  const client = useQueryClient();
  const [filter, setFilter] = useState<typeof transactionFilter._output>("ledger");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["staff-transactions", staffId, filter, page],
    queryFn: async () => transactionPage.parse(await request(withInput(path, { filter, page }))),
    retry: false,
    gcTime: 0,
  });
  const verify = useMutation({
    mutationFn: (reference: string) => request<{ credited: boolean }>(path, { reference }),
    onSuccess: async ({ credited }) => {
      if (!credited) return;
      if (page > 0 && query.data?.rows.length === 1) setPage(page - 1);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["staff-transactions", staffId] }),
        ...["me", "wallet", "paystack"].map((key) =>
          client.invalidateQueries({ queryKey: ["player", "NGN", key] }),
        ),
      ]);
    },
  });
  const data = query.data;
  const busy = query.isFetching || verify.isPending;
  return {
    filter,
    setFilter,
    page,
    setPage,
    query,
    verify,
    verifyPayment: verify.mutate,
    data,
    busy,
  };
}
