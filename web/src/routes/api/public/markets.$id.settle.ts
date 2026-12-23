import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/markets/$id/settle")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "settleMarket",
        summary: "Staff enter the result and the pool is paid out; a null result cancels the question and returns every stake.",
        input: z.object({ id: z.uuid(), resultIndex: z.number().int().min(0).max(3).nullable() }),
        output: z.object({ settled: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const { error } = await supabase.rpc("settle_market", { p_market: input.id, p_result: input.resultIndex ?? -1 });
          if (error) gameError(error);
          return { settled: true };
        },
      }),
    ),
  },
});
