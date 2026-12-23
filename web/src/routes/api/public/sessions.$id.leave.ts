import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { gameError } from "@/lib/game.server";

export const Route = createFileRoute("/api/public/sessions/$id/leave")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "leaveSession",
        summary: "Leaves a session before it starts and returns the stake; the creator leaving cancels it for everyone.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ left: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const { error } = await supabase.rpc("leave_session", { p_session: input.id });
          if (error) gameError(error);
          return { left: true };
        },
      }),
    ),
  },
});
