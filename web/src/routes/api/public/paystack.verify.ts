import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/paystack/verify")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "verifyPaystackDeposit",
        input: z.object({ reference: z.string().regex(/^callit-[a-f0-9-]{36}$/) }),
        output: z.object({ credited: z.boolean() }),
        handler: async ({ userId, input }) => {
          const { confirmPayment } = await import("@/integrations/paystack/paystack.server");
          return confirmPayment(input.reference, userId);
        },
      }),
    ),
  },
});
