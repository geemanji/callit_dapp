import { NGN } from "../../../../../mobile/lib/assets";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/paystack")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "pendingPaystackDeposits",
        output: z.object({
          deposits: z.array(
            z.object({
              reference: z.string(),
              amount_kobo: z.number().int(),
              created_at: z.string(),
            }),
          ),
        }),
        handler: async ({ userId }) => {
          const { pendingPayments } = await import("@/integrations/paystack/paystack.server");
          return pendingPayments(userId);
        },
      }),
      apiPost({
        name: "startPaystackDeposit",
        input: z.object({ amountCents: z.number().int().min(Number(NGN.minStake)).max(100000000) }),
        output: z.object({ url: z.string() }),
        handler: async ({ userId, input, request }) => {
          const { startPayment } = await import("@/integrations/paystack/paystack.server");
          return startPayment(userId, input.amountCents, request);
        },
      }),
    ),
  },
});
