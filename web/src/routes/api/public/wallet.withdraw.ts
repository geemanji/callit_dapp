import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/wallet/withdraw")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "withdrawFunds",
        input: z.object({ amountCents: z.number().int().min(50000).max(100000000) }),
        output: z.object({ balanceCents: z.number() }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("withdraw_funds", { p_amount: input.amountCents });
          if (error) gameError(error);
          return { balanceCents: Number(data) };
        },
      }),
    ),
  },
});
