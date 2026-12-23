import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/wallet/deposit")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "depositFunds",
        input: z.object({ amountCents: z.number().int().min(50000).max(100000000) }),
        output: z.object({ balanceCents: z.number() }),
        handler: async () => {
          throw apiError(410, "Use Paystack checkout in the web wallet to add funds.");
        },
      }),
    ),
  },
});
