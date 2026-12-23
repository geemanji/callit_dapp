import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Result = z.object({
  status: z.enum(["won", "lost"]),
  correctIndex: z.number(),
  payoutCents: z.number(),
  balanceCents: z.number(),
});

export const Route = createFileRoute("/api/public/rounds/$id/answer")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "answerRound",
        summary: "Settles a quiz call. A null pick means the clock ran out.",
        input: z.object({ id: z.uuid(), pickedIndex: z.number().int().min(0).max(3).nullable() }),
        output: Result,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("answer_round", { p_id: input.id, p_index: input.pickedIndex ?? -1 });
          if (error) gameError(error);
          return Result.parse(data);
        },
      }),
    ),
  },
});
