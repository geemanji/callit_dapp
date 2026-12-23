import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { transactionFilter, transactionPage } from "@/lib/api-schemas/staff-transactions";

export const Route = createFileRoute("/api/public/staff/transactions")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listStaffTransactions",
        input: z.object({ filter: transactionFilter, page: z.number().int().min(0).max(1000000) }),
        output: transactionPage,
        handler: async (ctx) => {
          const { listStaffTransactions } = await import("@/lib/staff-transactions.server");
          return listStaffTransactions(ctx, ctx.input.filter, ctx.input.page);
        },
      }),
      apiPost({
        name: "verifyStaffDeposit",
        input: z.object({ reference: z.string().regex(/^callit-[a-f0-9-]{36}$/) }),
        output: z.object({ credited: z.boolean() }),
        handler: async (ctx) => {
          const { verifyStaffDeposit } = await import("@/lib/staff-transactions.server");
          return verifyStaffDeposit(ctx, ctx.input.reference);
        },
      }),
    ),
  },
});
