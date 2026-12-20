import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

const Result = z.object({ correct: z.boolean(), correctIndex: z.number() });

export const Route = createFileRoute("/api/public/sessions/$id/answer")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "answerSessionQuestion",
        summary: "Answers the player's current session question. A null pick means the clock ran out.",
        input: z.object({ id: z.uuid(), index: z.number().int().min(0), pickedIndex: z.number().int().min(0).max(3).nullable() }),
        output: Result,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("answer_session_question", {
            p_session: input.id,
            p_idx: input.index,
            p_index: input.pickedIndex ?? -1,
          });
          if (error) gameError(error);
          return Result.parse(data);
        },
      }),
    ),
  },
});
