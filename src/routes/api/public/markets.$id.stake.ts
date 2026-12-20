import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { StakeCents } from "@/lib/api-schemas/game";
import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/markets/$id/stake")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "stakeOnMarket",
        summary: "Stakes on one outcome of a future-event question.",
        input: z.object({ id: z.uuid(), optionIndex: z.number().int().min(0).max(3), stakeCents: StakeCents }),
        output: z.object({ balanceCents: z.number() }),
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("place_market_stake", {
            p_market: input.id,
            p_index: input.optionIndex,
            p_stake: input.stakeCents,
          });
          if (error) gameError(error);
          return { balanceCents: Number(data) };
        },
      }),
    ),
  },
});
